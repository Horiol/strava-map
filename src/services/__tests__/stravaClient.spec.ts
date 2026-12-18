import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  AxiosError,
  type AxiosAdapter,
  type AxiosInstance,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios'

import { createStravaClient, isNearRateLimit, type RateLimitInfo } from '../stravaClient'

type Reply = { status: number; headers?: Record<string, string>; data?: unknown }

/**
 * Install a mock adapter that answers each request with the next queued
 * reply (the last reply repeats). Non-2xx replies reject with an
 * `AxiosError`, the same way axios' built-in adapters do.
 */
function mockAdapter(client: AxiosInstance, replies: Reply[]) {
  let call = 0
  const adapter = vi.fn<AxiosAdapter>(async (config: InternalAxiosRequestConfig) => {
    const reply = replies[Math.min(call, replies.length - 1)]!
    call += 1
    const response: AxiosResponse = {
      status: reply.status,
      statusText: String(reply.status),
      headers: reply.headers ?? {},
      data: reply.data ?? null,
      config,
    }
    if (reply.status >= 200 && reply.status < 300) return response
    throw new AxiosError(
      `Request failed with status code ${reply.status}`,
      reply.status >= 500 ? AxiosError.ERR_BAD_RESPONSE : AxiosError.ERR_BAD_REQUEST,
      config,
      null,
      response,
    )
  })
  client.defaults.adapter = adapter
  return adapter
}

describe('createStravaClient retry behaviour', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('returns successful responses without retrying', async () => {
    const client = createStravaClient()
    const adapter = mockAdapter(client, [{ status: 200, data: { ok: true } }])

    await expect(client.get('/athlete')).resolves.toMatchObject({ data: { ok: true } })
    expect(adapter).toHaveBeenCalledTimes(1)
  })

  it('retries a 429 after the Retry-After delay (seconds)', async () => {
    const client = createStravaClient()
    const adapter = mockAdapter(client, [
      { status: 429, headers: { 'retry-after': '2' } },
      { status: 200, data: 'ok' },
    ])

    const request = client.get('/athlete/activities')
    await vi.advanceTimersByTimeAsync(0)
    expect(adapter).toHaveBeenCalledTimes(1)

    await vi.advanceTimersByTimeAsync(1999)
    expect(adapter).toHaveBeenCalledTimes(1)

    await vi.advanceTimersByTimeAsync(1)
    await expect(request).resolves.toMatchObject({ data: 'ok' })
    expect(adapter).toHaveBeenCalledTimes(2)
  })

  it('defaults to a 30 s wait when Retry-After is missing or invalid', async () => {
    const client = createStravaClient()
    const adapter = mockAdapter(client, [
      { status: 429, headers: { 'retry-after': 'soon' } },
      { status: 200 },
    ])

    const request = client.get('/x')
    await vi.advanceTimersByTimeAsync(29_999)
    expect(adapter).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    await request
    expect(adapter).toHaveBeenCalledTimes(2)
  })

  it('gives up on 429 after 2 retries', async () => {
    const client = createStravaClient()
    const adapter = mockAdapter(client, [{ status: 429, headers: { 'retry-after': '1' } }])

    const assertion = expect(client.get('/x')).rejects.toMatchObject({
      response: { status: 429 },
    })
    await vi.advanceTimersByTimeAsync(10_000)
    await assertion
    expect(adapter).toHaveBeenCalledTimes(3)
  })

  it('retries 5xx with exponential backoff (500 ms → 1 s → 2 s)', async () => {
    const client = createStravaClient()
    const adapter = mockAdapter(client, [
      { status: 502 },
      { status: 503 },
      { status: 500 },
      { status: 200, data: 'recovered' },
    ])

    const request = client.get('/x')
    await vi.advanceTimersByTimeAsync(0)
    expect(adapter).toHaveBeenCalledTimes(1)

    await vi.advanceTimersByTimeAsync(499)
    expect(adapter).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(adapter).toHaveBeenCalledTimes(2)

    await vi.advanceTimersByTimeAsync(999)
    expect(adapter).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(1)
    expect(adapter).toHaveBeenCalledTimes(3)

    await vi.advanceTimersByTimeAsync(1999)
    expect(adapter).toHaveBeenCalledTimes(3)
    await vi.advanceTimersByTimeAsync(1)

    await expect(request).resolves.toMatchObject({ data: 'recovered' })
    expect(adapter).toHaveBeenCalledTimes(4)
  })

  it('gives up on 5xx after 3 retries', async () => {
    const client = createStravaClient()
    const adapter = mockAdapter(client, [{ status: 500 }])

    const assertion = expect(client.get('/x')).rejects.toMatchObject({
      response: { status: 500 },
    })
    await vi.advanceTimersByTimeAsync(10_000)
    await assertion
    expect(adapter).toHaveBeenCalledTimes(4)
  })

  it('does not retry other 4xx errors', async () => {
    const client = createStravaClient()
    const adapter = mockAdapter(client, [{ status: 404 }])

    await expect(client.get('/x')).rejects.toMatchObject({ response: { status: 404 } })
    expect(adapter).toHaveBeenCalledTimes(1)
  })
})

describe('rate-limit header parsing', () => {
  it('reports parsed usage/limit on successful responses', async () => {
    const onRateLimit = vi.fn()
    const client = createStravaClient({ onRateLimit })
    mockAdapter(client, [
      {
        status: 200,
        headers: { 'x-ratelimit-usage': '10, 250', 'x-ratelimit-limit': '200,2000' },
      },
    ])

    await client.get('/x')
    expect(onRateLimit).toHaveBeenCalledWith({
      shortUsage: 10,
      dailyUsage: 250,
      shortLimit: 200,
      dailyLimit: 2000,
    })
  })

  it('reports rate-limit info on error responses too', async () => {
    const onRateLimit = vi.fn()
    const client = createStravaClient({ onRateLimit })
    mockAdapter(client, [
      {
        status: 404,
        headers: { 'x-ratelimit-usage': '1,2', 'x-ratelimit-limit': '100,1000' },
      },
    ])

    await expect(client.get('/x')).rejects.toBeInstanceOf(AxiosError)
    expect(onRateLimit).toHaveBeenCalledWith({
      shortUsage: 1,
      dailyUsage: 2,
      shortLimit: 100,
      dailyLimit: 1000,
    })
  })

  it('does not report when headers are missing', async () => {
    const onRateLimit = vi.fn()
    const client = createStravaClient({ onRateLimit })
    mockAdapter(client, [{ status: 200, headers: { 'x-ratelimit-usage': '1,2' } }])

    await client.get('/x')
    expect(onRateLimit).not.toHaveBeenCalled()
  })

  it('maps non-numeric values to undefined', async () => {
    const onRateLimit = vi.fn()
    const client = createStravaClient({ onRateLimit })
    mockAdapter(client, [
      { status: 200, headers: { 'x-ratelimit-usage': 'abc,5', 'x-ratelimit-limit': '100' } },
    ])

    await client.get('/x')
    expect(onRateLimit).toHaveBeenCalledWith({
      shortUsage: undefined,
      dailyUsage: 5,
      shortLimit: 100,
      dailyLimit: undefined,
    })
  })

  it('warns when the response is close to the limit', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const client = createStravaClient()
    mockAdapter(client, [
      { status: 200, headers: { 'x-ratelimit-usage': '160,10', 'x-ratelimit-limit': '200,2000' } },
    ])

    await client.get('/x')
    expect(warn).toHaveBeenCalledWith('[Strava] Approaching rate limit', expect.any(Object))
  })
})

describe('isNearRateLimit', () => {
  const info = (over: Partial<RateLimitInfo>): RateLimitInfo => ({
    shortUsage: 0,
    shortLimit: 200,
    dailyUsage: 0,
    dailyLimit: 2000,
    ...over,
  })

  it('is false well below both limits', () => {
    expect(isNearRateLimit(info({ shortUsage: 50, dailyUsage: 500 }))).toBe(false)
  })

  it('is true at 80% of the short window', () => {
    expect(isNearRateLimit(info({ shortUsage: 159 }))).toBe(false)
    expect(isNearRateLimit(info({ shortUsage: 160 }))).toBe(true)
  })

  it('is true at 80% of the daily window', () => {
    expect(isNearRateLimit(info({ dailyUsage: 1599 }))).toBe(false)
    expect(isNearRateLimit(info({ dailyUsage: 1600 }))).toBe(true)
  })

  it('ignores unknown values and zero limits', () => {
    expect(isNearRateLimit({})).toBe(false)
    expect(isNearRateLimit({ shortUsage: 500 })).toBe(false)
    expect(isNearRateLimit(info({ shortUsage: 5, shortLimit: 0 }))).toBe(false)
  })
})

import { beforeEach, describe, expect, it, vi } from 'vitest'

import { StravaService, type StravaActivity } from '../strava'

/**
 * These tests cover the paging / merge logic of
 * `fetchAllActivitiesAndCache` only. Network access is stubbed by
 * spying on `getActivities`; persistence is incidental (jsdom's
 * localStorage) and deliberately not asserted so the tests stay valid
 * if the cache backend changes.
 */

const PAGE_SIZE = 200

let nextId = 1

function activity(over: Partial<StravaActivity> = {}): StravaActivity {
  const id = over.id ?? nextId++
  return {
    id,
    name: `Activity ${id}`,
    distance: 1000,
    moving_time: 600,
    elapsed_time: 600,
    total_elevation_gain: 0,
    type: 'Run',
    // Higher id → more recent, so sort order is predictable.
    start_date: new Date(Date.UTC(2024, 0, 1) + id * 60_000).toISOString(),
    start_date_local: '',
    timezone: '',
    utc_offset: 0,
    start_latlng: [41.39, 2.16],
    end_latlng: [41.39, 2.16],
    map: { id: `m${id}`, summary_polyline: '', resource_state: 2 },
    average_speed: 3,
    max_speed: 4,
    kudos_count: 0,
    comment_count: 0,
    athlete_count: 1,
    photo_count: 0,
    achievement_count: 0,
    ...over,
  }
}

function page(count: number): StravaActivity[] {
  return Array.from({ length: count }, () => activity())
}

function createService() {
  return new StravaService({ clientId: 'id', clientSecret: 'secret', redirectUri: 'http://x' })
}

/** Stub `getActivities` so that page N returns `pages[N - 1]` (or `[]`). */
function stubPages(service: StravaService, pages: StravaActivity[][]) {
  return vi
    .spyOn(service, 'getActivities')
    .mockImplementation(async (pageNumber = 1) => pages[pageNumber - 1] ?? [])
}

function requestedPages(spy: ReturnType<typeof stubPages>): number[] {
  return spy.mock.calls.map((call) => call[0] ?? 1)
}

describe('StravaService.fetchAllActivitiesAndCache', () => {
  beforeEach(() => {
    localStorage.clear()
    nextId = 1
  })

  it('stops after the probe when page 1 is not full', async () => {
    const service = createService()
    const spy = stubPages(service, [page(5)])

    const result = await service.fetchAllActivitiesAndCache({ afterTimestamp: 1_700_000_000 })

    expect(requestedPages(spy)).toEqual([1])
    expect(spy).toHaveBeenCalledWith(1, PAGE_SIZE, 1_700_000_000)
    expect(result).toHaveLength(5)
  })

  it('handles an empty account', async () => {
    const service = createService()
    const spy = stubPages(service, [])

    await expect(service.fetchAllActivitiesAndCache()).resolves.toEqual([])
    expect(requestedPages(spy)).toEqual([1])
  })

  it('fetches remaining pages in batches of 3 after a full probe', async () => {
    const service = createService()
    const spy = stubPages(service, [page(PAGE_SIZE), page(PAGE_SIZE), page(50)])

    const result = await service.fetchAllActivitiesAndCache({ afterTimestamp: 123 })

    // Probe (1) + one batch (2, 3, 4); page 3 is short so no further batch.
    expect(requestedPages(spy)).toEqual([1, 2, 3, 4])
    for (const call of spy.mock.calls) {
      expect(call[1]).toBe(PAGE_SIZE)
      expect(call[2]).toBe(123)
    }
    expect(result).toHaveLength(PAGE_SIZE * 2 + 50)
  })

  it('keeps dispatching batches while every page is full', async () => {
    const service = createService()
    const pages = [...Array.from({ length: 5 }, () => page(PAGE_SIZE)), page(10)]
    const spy = stubPages(service, pages)

    const result = await service.fetchAllActivitiesAndCache()

    // Probe 1, batch 2-4, batch 5-7 (page 6 short → stop).
    expect(requestedPages(spy)).toEqual([1, 2, 3, 4, 5, 6, 7])
    expect(result).toHaveLength(PAGE_SIZE * 5 + 10)
  })

  it('stops when a batch page comes back exactly empty', async () => {
    const service = createService()
    const spy = stubPages(service, [
      page(PAGE_SIZE),
      page(PAGE_SIZE),
      page(PAGE_SIZE),
      page(PAGE_SIZE),
    ])

    const result = await service.fetchAllActivitiesAndCache()

    // Pages 2-4 are full, so a second batch (5-7) is needed to find the end.
    expect(requestedPages(spy)).toEqual([1, 2, 3, 4, 5, 6, 7])
    expect(result).toHaveLength(PAGE_SIZE * 4)
  })

  it('filters out activities without start_latlng', async () => {
    const service = createService()
    const withGps = activity()
    stubPages(service, [[withGps, activity({ start_latlng: null })]])

    const result = await service.fetchAllActivitiesAndCache()

    expect(result.map((a) => a.id)).toEqual([withGps.id])
  })

  it('merges with existing activities, dedupes by id and prefers fresh data', async () => {
    const service = createService()
    const old = activity({ id: 1, name: 'Old name' })
    const untouched = activity({ id: 2 })
    const updated = activity({ id: 1, name: 'New name' })
    const brandNew = activity({ id: 3 })
    stubPages(service, [[updated, brandNew]])

    const result = await service.fetchAllActivitiesAndCache({ existing: [old, untouched] })

    expect(result.map((a) => a.id)).toEqual([3, 2, 1])
    expect(result.find((a) => a.id === 1)?.name).toBe('New name')
  })

  it('dedupes activities that appear on more than one page', async () => {
    const service = createService()
    const first = page(PAGE_SIZE)
    const shifted = [first[PAGE_SIZE - 1]!, ...page(9)]
    stubPages(service, [first, shifted])

    const result = await service.fetchAllActivitiesAndCache()

    expect(result).toHaveLength(PAGE_SIZE + 9)
    expect(new Set(result.map((a) => a.id)).size).toBe(result.length)
  })

  it('returns activities sorted newest first', async () => {
    const service = createService()
    const a = activity({ id: 10 })
    const b = activity({ id: 30 })
    const c = activity({ id: 20 })
    stubPages(service, [[a, b, c]])

    const result = await service.fetchAllActivitiesAndCache()

    expect(result.map((x) => x.id)).toEqual([30, 20, 10])
  })

  it('reports progress after the probe and after each batch', async () => {
    const service = createService()
    stubPages(service, [page(PAGE_SIZE), page(PAGE_SIZE), page(3)])
    const onProgress = vi.fn()

    await service.fetchAllActivitiesAndCache({ onProgress })

    const calls = onProgress.mock.calls.map((c) => c[0])
    // Each snapshot carries everything known so far (newest first).
    expect(calls.map((p) => p.activities.length)).toEqual(calls.map((p) => p.activitiesKnown))
    expect(
      calls.map(({ pagesFetched, activitiesKnown }) => ({ pagesFetched, activitiesKnown })),
    ).toEqual([
      { pagesFetched: 1, activitiesKnown: PAGE_SIZE },
      // Ingestion stops at the short page (3), so page 4 isn't counted.
      { pagesFetched: 3, activitiesKnown: PAGE_SIZE * 2 + 3 },
    ])
  })

  it('propagates errors from page requests', async () => {
    const service = createService()
    vi.spyOn(service, 'getActivities').mockRejectedValue(new Error('boom'))

    await expect(service.fetchAllActivitiesAndCache()).rejects.toThrow('boom')
  })
})

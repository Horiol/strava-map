import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

import { useAuthStore } from '../auth'

describe('useAuthStore', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  it('reads the initial auth state from the stored token', () => {
    expect(useAuthStore().isAuthenticated).toBe(false)

    localStorage.setItem('strava_access_token', 'token')
    setActivePinia(createPinia())
    expect(useAuthStore().isAuthenticated).toBe(true)
  })

  it('shares one StravaService instance', () => {
    const a = useAuthStore()
    const b = useAuthStore()
    expect(a.service).toBe(b.service)
  })

  it('handleCallback exchanges the code and marks the user authenticated', async () => {
    const auth = useAuthStore()
    const exchange = vi
      .spyOn(auth.service, 'exchangeCodeForToken')
      .mockImplementation(async () => {
        localStorage.setItem('strava_access_token', 'fresh')
      })
    vi.spyOn(auth.service, 'isAuthenticated').mockImplementation(
      () => !!localStorage.getItem('strava_access_token'),
    )

    await auth.handleCallback('abc')

    expect(exchange).toHaveBeenCalledWith('abc')
    expect(auth.isAuthenticated).toBe(true)
  })

  it('handleCallback rethrows and stays logged out when the exchange fails', async () => {
    const auth = useAuthStore()
    vi.spyOn(auth.service, 'exchangeCodeForToken').mockRejectedValue(
      new Error('Authentication failed: bad code'),
    )

    await expect(auth.handleCallback('bad')).rejects.toThrow('bad code')
    expect(auth.isAuthenticated).toBe(false)
  })

  it('logout clears the service (tokens + cache) and the auth flag', async () => {
    localStorage.setItem('strava_access_token', 'token')
    setActivePinia(createPinia())
    const auth = useAuthStore()
    const logout = vi.spyOn(auth.service, 'logout').mockResolvedValue()

    await auth.logout()

    expect(logout).toHaveBeenCalledOnce()
    expect(auth.isAuthenticated).toBe(false)
  })

  it('login redirects to the Strava auth URL', () => {
    const auth = useAuthStore()
    vi.spyOn(auth.service, 'getAuthUrl').mockReturnValue('https://strava.test/oauth')
    const location = { href: '' }
    vi.stubGlobal('location', location)
    try {
      auth.login()
      expect(location.href).toBe('https://strava.test/oauth')
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

import type { GetCachedActivitiesOptions } from '@/services/strava'
import { SEARCH_DEBOUNCE_MS, useActivitiesStore } from '../activities'
import { useAuthStore } from '../auth'
import { activity } from './fixtures'

function setup({ authenticated = true } = {}) {
  if (authenticated) localStorage.setItem('strava_access_token', 'token')
  setActivePinia(createPinia())
  const auth = useAuthStore()
  const store = useActivitiesStore()
  return { auth, store }
}

describe('useActivitiesStore', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  describe('sorting and filtering', () => {
    it('sorts newest first without mutating the source array', () => {
      const { store } = setup()
      const older = activity({ start_date: '2024-01-01T00:00:00Z' })
      const newer = activity({ start_date: '2024-06-01T00:00:00Z' })
      const source = [older, newer]
      store.activities = source

      expect(store.sortedActivities.map((a) => a.id)).toEqual([newer.id, older.id])
      expect(store.activities.map((a) => a.id)).toEqual([older.id, newer.id])
    })

    it('filters by type and (debounced) search, keeping the sorted order', () => {
      vi.useFakeTimers()
      const { store } = setup()
      const a = activity({ type: 'Run', name: 'Morning Col run' })
      const b = activity({ type: 'Ride', name: 'Col de la Creu' })
      const c = activity({ type: 'Run', name: 'Track session' })
      store.activities = [a, b, c]

      store.selectedType = 'Run'
      expect(store.filteredActivities.map((x) => x.id)).toEqual([c.id, a.id])

      store.searchQuery = 'col'
      vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS)
      expect(store.filteredActivities.map((x) => x.id)).toEqual([a.id])

      store.selectedType = ''
      expect(store.filteredActivities.map((x) => x.id)).toEqual([b.id, a.id])
    })
  })

  describe('debounced search', () => {
    it('applies the search only after the debounce delay', () => {
      vi.useFakeTimers()
      const { store } = setup()

      store.searchQuery = 'c'
      store.searchQuery = 'co'
      vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS - 1)
      expect(store.debouncedSearchQuery).toBe('')

      store.searchQuery = 'col'
      vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS - 1)
      expect(store.debouncedSearchQuery).toBe('')
      vi.advanceTimersByTime(1)
      expect(store.debouncedSearchQuery).toBe('col')
    })

    it('applies clearing the search immediately', () => {
      vi.useFakeTimers()
      const { store } = setup()
      store.searchQuery = 'col'
      vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS)

      store.searchQuery = ''
      expect(store.debouncedSearchQuery).toBe('')
    })

    it('setSearchQueryImmediate skips the debounce', () => {
      vi.useFakeTimers()
      const { store } = setup()
      store.setSearchQueryImmediate('col')
      expect(store.searchQuery).toBe('col')
      expect(store.debouncedSearchQuery).toBe('col')
    })
  })

  describe('load', () => {
    it('does nothing when logged out', async () => {
      const { auth, store } = setup({ authenticated: false })
      const get = vi.spyOn(auth.service, 'getCachedActivities')

      await store.load()

      expect(get).not.toHaveBeenCalled()
      expect(store.loading).toBe(false)
    })

    it('stores the result and resets loading/error', async () => {
      const { auth, store } = setup()
      const list = [activity(), activity()]
      vi.spyOn(auth.service, 'getCachedActivities').mockResolvedValue(list)
      store.error = 'old error'

      const pending = store.load()
      // Reset synchronously, before the first await.
      expect(store.error).toBeNull()
      expect(store.loading).toBe(true)
      await pending

      expect(store.activities).toEqual(list)
      expect(store.loading).toBe(false)
      expect(store.syncProgress).toBeNull()
    })

    it('applies progressive snapshots and exposes sync progress', async () => {
      const { auth, store } = setup()
      const cached = [activity()]
      const page = [activity(), ...cached]
      let release!: () => void
      const seen: { ids: number[]; label: string | null }[] = []

      vi.spyOn(auth.service, 'getCachedActivities').mockImplementation(
        async (opts?: boolean | GetCachedActivitiesOptions) => {
          const { onProgress } = opts as GetCachedActivitiesOptions
          onProgress?.({ pagesFetched: 0, activitiesKnown: 1, activities: cached })
          seen.push({ ids: store.activities.map((a) => a.id), label: store.syncLabel })
          onProgress?.({ pagesFetched: 1, activitiesKnown: 2, activities: page })
          seen.push({ ids: store.activities.map((a) => a.id), label: store.syncLabel })
          await new Promise<void>((resolve) => (release = resolve))
          return page
        },
      )

      const pending = store.load({ forceIncremental: true })
      await Promise.resolve()
      // Cached snapshot (pagesFetched 0) fills the list but isn't "progress".
      expect(seen[0]).toEqual({
        ids: cached.map((a) => a.id),
        label: 'Checking for new activities…',
      })
      expect(seen[1]).toEqual({ ids: page.map((a) => a.id), label: 'Syncing · 2 activities' })
      expect(store.syncProgress?.pagesFetched).toBe(1)

      release()
      await pending
      expect(store.syncLabel).toBeNull()
      expect(store.syncProgress).toBeNull()
    })

    it('refresh() forces an incremental sync', async () => {
      const { auth, store } = setup()
      const get = vi.spyOn(auth.service, 'getCachedActivities').mockResolvedValue([])

      await store.refresh()

      expect(get).toHaveBeenCalledWith(expect.objectContaining({ forceIncremental: true }))
    })

    it('keeps the user signed in on a non-auth error', async () => {
      const { auth, store } = setup()
      store.activities = [activity()]
      vi.spyOn(auth.service, 'getCachedActivities').mockRejectedValue(new Error('Network down'))
      const logout = vi.spyOn(auth.service, 'logout')

      await store.load()

      expect(store.error).toBe('Network down')
      expect(store.activities).toHaveLength(1)
      expect(logout).not.toHaveBeenCalled()
      expect(auth.isAuthenticated).toBe(true)
    })

    it('logs out and clears activities when authentication failed', async () => {
      const { auth, store } = setup()
      store.activities = [activity()]
      vi.spyOn(auth.service, 'getCachedActivities').mockRejectedValue(
        new Error('Authentication failed: token expired'),
      )
      const logout = vi.spyOn(auth.service, 'logout').mockResolvedValue()

      await store.load()

      expect(logout).toHaveBeenCalledOnce()
      expect(auth.isAuthenticated).toBe(false)
      expect(store.activities).toEqual([])
      // The message stays so the toast can explain why the user was signed out.
      expect(store.error).toBe('Authentication failed: token expired')
      expect(store.loading).toBe(false)
    })
  })

  describe('selection and reset', () => {
    it('select / clearSelection', () => {
      const { store } = setup()
      store.select(42)
      expect(store.selectedActivityId).toBe(42)
      store.clearSelection()
      expect(store.selectedActivityId).toBeNull()
    })

    it('reset clears data, selection, filters and errors (logout)', async () => {
      vi.useFakeTimers()
      const { auth, store } = setup()
      vi.spyOn(auth.service, 'logout').mockResolvedValue()
      store.activities = [activity()]
      store.select(1)
      store.selectedType = 'Run'
      store.searchQuery = 'col'
      store.error = 'boom'

      await auth.logout()
      store.reset()
      // A pending debounce must not re-apply the old search.
      vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS)

      expect(auth.isAuthenticated).toBe(false)
      expect(store.activities).toEqual([])
      expect(store.selectedActivityId).toBeNull()
      expect(store.selectedType).toBe('')
      expect(store.searchQuery).toBe('')
      expect(store.debouncedSearchQuery).toBe('')
      expect(store.error).toBeNull()
    })
  })
})

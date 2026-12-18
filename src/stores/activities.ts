import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import type { GetCachedActivitiesOptions, StravaActivity, SyncProgress } from '@/services/strava'
import { formatNumber } from '@/utils/format'
import { useAuthStore } from './auth'

/** Filtering uses a debounced copy of the search so typing doesn't re-filter on every key. */
export const SEARCH_DEBOUNCE_MS = 150

export const useActivitiesStore = defineStore('activities', () => {
  const auth = useAuthStore()

  // ---------------------------------------------------------------
  // Data + sync state
  // ---------------------------------------------------------------
  const activities = ref<StravaActivity[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)
  const syncProgress = ref<SyncProgress | null>(null)

  // ---------------------------------------------------------------
  // Filters + selection
  // ---------------------------------------------------------------
  const selectedType = ref('')
  /** Bound to the search input. */
  const searchQuery = ref('')
  /** What filtering actually uses: `searchQuery` after `SEARCH_DEBOUNCE_MS`. */
  const debouncedSearchQuery = ref('')
  const selectedActivityId = ref<number | null>(null)

  let searchDebounceTimer: ReturnType<typeof setTimeout> | undefined
  watch(
    searchQuery,
    (value) => {
      clearTimeout(searchDebounceTimer)
      // Clearing the search applies immediately.
      if (!value.trim()) {
        debouncedSearchQuery.value = value
        return
      }
      searchDebounceTimer = setTimeout(() => {
        debouncedSearchQuery.value = value
      }, SEARCH_DEBOUNCE_MS)
    },
    { flush: 'sync' },
  )

  /** Set the search and apply it right away (no debounce), e.g. when restoring it from the URL. */
  function setSearchQueryImmediate(value: string) {
    searchQuery.value = value
    clearTimeout(searchDebounceTimer)
    debouncedSearchQuery.value = value
  }

  // ---------------------------------------------------------------
  // Getters
  // ---------------------------------------------------------------

  // Newest first. Sorts a copy (never the reactive source) and only re-runs
  // when the activities themselves change, not on every filter change.
  const sortedActivities = computed(() =>
    [...activities.value].sort(
      (a, b) => new Date(b.start_date).getTime() - new Date(a.start_date).getTime(),
    ),
  )

  // `filter` keeps the sorted order.
  const filteredActivities = computed(() => {
    let filtered = sortedActivities.value

    if (selectedType.value) {
      filtered = filtered.filter((activity) => activity.type === selectedType.value)
    }

    const query = debouncedSearchQuery.value.toLowerCase().trim()
    if (query) {
      filtered = filtered.filter((activity) => activity.name.toLowerCase().includes(query))
    }

    return filtered
  })

  const syncLabel = computed(() => {
    if (!loading.value) return null
    if (syncProgress.value) {
      return `Syncing · ${formatNumber(syncProgress.value.activitiesKnown)} activities`
    }
    return activities.value.length > 0 ? 'Checking for new activities…' : 'Syncing with Strava…'
  })

  // ---------------------------------------------------------------
  // Actions
  // ---------------------------------------------------------------

  /**
   * Load activities from cache or Strava. `error` is reset synchronously
   * (before the first `await`), which callers rely on to show an error
   * of their own after starting a load.
   */
  async function load(options: GetCachedActivitiesOptions = {}) {
    if (!auth.isAuthenticated) return
    try {
      loading.value = true
      error.value = null
      syncProgress.value = null
      activities.value = await auth.service.getCachedActivities({
        ...options,
        onProgress: (progress) => {
          // Fill the map and list progressively while the sync runs. Fires
          // once with the cached activities (pagesFetched 0) and then at most
          // once per page batch, each time with a fresh sorted snapshot.
          activities.value = progress.activities
          if (progress.pagesFetched > 0) syncProgress.value = progress
        },
      })
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load activities'
      error.value = message
      if (message.includes('Authentication failed')) {
        activities.value = []
        await auth.logout()
      }
    } finally {
      loading.value = false
      syncProgress.value = null
    }
  }

  // Warm refresh: bypass the cache TTL and fetch only activities newer
  // than the newest one we already have (incremental sync).
  const refresh = () => load({ forceIncremental: true })

  function select(id: number) {
    selectedActivityId.value = id
  }

  function clearSelection() {
    selectedActivityId.value = null
  }

  /** Back to a blank slate (e.g. after logout): data, selection, filters and errors. */
  function reset() {
    clearTimeout(searchDebounceTimer)
    activities.value = []
    error.value = null
    syncProgress.value = null
    selectedActivityId.value = null
    selectedType.value = ''
    searchQuery.value = ''
    debouncedSearchQuery.value = ''
  }

  return {
    activities,
    loading,
    error,
    syncProgress,
    selectedType,
    searchQuery,
    debouncedSearchQuery,
    selectedActivityId,
    sortedActivities,
    filteredActivities,
    syncLabel,
    setSearchQueryImmediate,
    load,
    refresh,
    select,
    clearSelection,
    reset,
  }
})

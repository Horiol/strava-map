import { watch } from 'vue'
import { useRoute, useRouter, type LocationQuery, type LocationQueryRaw } from 'vue-router'
import { useActivitiesStore } from '@/stores/activities'

/** URL query keys for the shareable list/map state: `?type=Run&q=col&activity=123`. */
const TYPE_KEY = 'type'
const SEARCH_KEY = 'q'
const ACTIVITY_KEY = 'activity'

interface QueryState {
  type: string
  q: string
  activity: number | null
}

const first = (value: LocationQuery[string] | undefined): string =>
  (Array.isArray(value) ? value[0] : value) ?? ''

const parseId = (raw: string): number | null => {
  const id = Number(raw)
  return raw && Number.isSafeInteger(id) ? id : null
}

const readQuery = (query: LocationQuery): QueryState => ({
  type: first(query[TYPE_KEY]),
  q: first(query[SEARCH_KEY]),
  activity: parseId(first(query[ACTIVITY_KEY])),
})

/**
 * Two-way sync between the activities store (type filter, search, selected
 * activity) and the URL query, so a view can be shared and survives a reload.
 * Writes use `router.replace` (no history entries) and leave every other
 * query key alone (e.g. `auth_error`, which HomeView consumes itself).
 *
 * Call from the component that owns the home route; the watchers stop when
 * it unmounts.
 */
export function useActivityQuerySync() {
  const route = useRoute()
  const router = useRouter()
  const store = useActivitiesStore()

  // A selection restored from the URL is applied once its activity has been
  // loaded, so the map flies to it and the list scrolls to its card.
  let pendingId: number | null = null

  const applyPending = () => {
    if (pendingId == null) return
    if (store.activities.some((activity) => activity.id === pendingId)) {
      store.select(pendingId)
      pendingId = null
    } else if (!store.loading && store.activities.length > 0) {
      // Loaded, and it isn't there (deleted, or another account): drop it.
      pendingId = null
    }
  }

  const applyFromRoute = () => {
    const next = readQuery(route.query)
    if (next.type !== store.selectedType) store.selectedType = next.type
    // Compare with the debounced value: while the user is typing, the URL
    // still holds the previous (applied) search and must not overwrite it.
    if (next.q !== store.debouncedSearchQuery) store.setSearchQueryImmediate(next.q)
    if (next.activity !== (store.selectedActivityId ?? pendingId)) {
      if (next.activity == null) {
        pendingId = null
        store.clearSelection()
      } else {
        pendingId = next.activity
        applyPending()
      }
    }
  }

  const writeToRoute = () => {
    const current = readQuery(route.query)
    const next: QueryState = {
      type: store.selectedType,
      q: store.debouncedSearchQuery.trim(),
      activity: store.selectedActivityId ?? pendingId,
    }
    if (
      next.type === current.type &&
      next.q === current.q &&
      next.activity === current.activity
    ) {
      return
    }

    const query: LocationQueryRaw = { ...route.query }
    delete query[TYPE_KEY]
    delete query[SEARCH_KEY]
    delete query[ACTIVITY_KEY]
    if (next.type) query[TYPE_KEY] = next.type
    if (next.q) query[SEARCH_KEY] = next.q
    if (next.activity != null) query[ACTIVITY_KEY] = String(next.activity)
    void router.replace({ query })
  }

  applyFromRoute()

  watch(
    () => [route.query[TYPE_KEY], route.query[SEARCH_KEY], route.query[ACTIVITY_KEY]],
    applyFromRoute,
  )
  watch(() => [store.activities, store.loading], applyPending)
  watch(
    () => [store.selectedType, store.debouncedSearchQuery, store.selectedActivityId],
    () => {
      // A selection made by the user wins over one still waiting to load.
      if (store.selectedActivityId != null) pendingId = null
      writeToRoute()
    },
  )
}

import { clear, createStore, entries, promisifyRequest, setMany, type UseStore } from 'idb-keyval'
import type { StravaActivity } from './strava'

/**
 * IndexedDB-backed activity cache.
 *
 * Layout: a single object store (`strava-map` / `activities`) holding one
 * record per activity keyed by its numeric Strava id, plus one string-keyed
 * meta record with the last successful sync time. Numeric vs string keys
 * keep the two apart without needing a second object store (idb-keyval's
 * `createStore` only creates one store per database).
 *
 * Every operation degrades gracefully: if IndexedDB is unavailable or
 * throws (private mode, quota, blocked upgrade…), reads behave as an empty
 * cache and writes are dropped with a warning. The sync never crashes
 * because of the cache.
 */

const DB_NAME = 'strava-map'
const STORE_NAME = 'activities'
const META_KEY = '__meta__'

/** Legacy localStorage keys, migrated once into IndexedDB. */
const LEGACY_CACHE_KEY = 'strava_activities_cache'
const LEGACY_CACHE_TIME_KEY = 'strava_activities_cache_time'

interface CacheMeta {
  /** Unix-epoch seconds of the last successful sync. */
  syncedAt: number
}

export interface CachedActivities {
  activities: StravaActivity[]
  /** Unix-epoch seconds of the last successful sync, if any. */
  syncedAt: number | null
}

let store: UseStore | null | undefined

function getStore(): UseStore | null {
  if (store !== undefined) return store
  try {
    store = typeof indexedDB === 'undefined' ? null : createStore(DB_NAME, STORE_NAME)
  } catch (error) {
    console.warn('[Strava] IndexedDB unavailable, activity cache disabled', error)
    store = null
  }
  return store
}

function warn(action: string, error: unknown): void {
  console.warn(`[Strava] Failed to ${action} activity cache`, error)
}

/**
 * Import the legacy localStorage cache into IndexedDB (once) and remove the
 * legacy keys. If the IndexedDB write fails the legacy keys are kept so
 * nothing is lost and the import is retried next time.
 */
async function migrateLegacyCache(idb: UseStore): Promise<void> {
  let raw: string | null
  let rawTime: string | null
  try {
    raw = localStorage.getItem(LEGACY_CACHE_KEY)
    rawTime = localStorage.getItem(LEGACY_CACHE_TIME_KEY)
  } catch {
    return
  }
  if (raw == null && rawTime == null) return

  let legacy: StravaActivity[] = []
  try {
    const parsed = raw ? JSON.parse(raw) : []
    if (Array.isArray(parsed)) legacy = parsed as StravaActivity[]
  } catch {
    // Corrupt legacy cache — nothing worth importing.
  }

  const syncedAt = rawTime ? parseInt(rawTime, 10) : NaN
  const records: [IDBValidKey, unknown][] = legacy.map((a) => [a.id, a])
  if (legacy.length > 0 && Number.isFinite(syncedAt)) {
    records.push([META_KEY, { syncedAt } satisfies CacheMeta])
  }

  try {
    if (records.length > 0) await setMany(records, idb)
    localStorage.removeItem(LEGACY_CACHE_KEY)
    localStorage.removeItem(LEGACY_CACHE_TIME_KEY)
  } catch (error) {
    warn('migrate legacy', error)
  }
}

/** Read every cached activity (unsorted) plus the last sync time. */
export async function readActivityCache(): Promise<CachedActivities> {
  const idb = getStore()
  if (!idb) return { activities: [], syncedAt: null }
  try {
    await migrateLegacyCache(idb)
    const all = await entries<IDBValidKey, unknown>(idb)
    const activities: StravaActivity[] = []
    let syncedAt: number | null = null
    for (const [key, value] of all) {
      if (typeof key === 'number') {
        activities.push(value as StravaActivity)
      } else if (key === META_KEY) {
        const t = (value as CacheMeta | undefined)?.syncedAt
        syncedAt = typeof t === 'number' && Number.isFinite(t) ? t : null
      }
    }
    return { activities, syncedAt }
  } catch (error) {
    warn('read', error)
    return { activities: [], syncedAt: null }
  }
}

/**
 * Persist a sync result in a single transaction.
 *
 *   - `replace: false` → upsert only `changed` (incremental sync: the store
 *     already holds the rest).
 *   - `replace: true`  → clear the store first, then write `changed` (full
 *     sync: drops activities deleted on Strava since the last sync).
 *
 * The sync time is updated in the same transaction.
 */
export async function writeActivityCache(
  changed: StravaActivity[],
  { replace = false, syncedAt = Math.floor(Date.now() / 1000) } = {},
): Promise<void> {
  const idb = getStore()
  if (!idb) return
  try {
    await idb('readwrite', (s) => {
      if (replace) s.clear()
      for (const activity of changed) s.put(activity, activity.id)
      s.put({ syncedAt } satisfies CacheMeta, META_KEY)
      return promisifyRequest(s.transaction)
    })
  } catch (error) {
    // Quota exceeded, aborted transaction… Don't crash the sync; the next
    // sync will retry.
    warn('write', error)
  }
}

/** Remove every cached activity, the sync time and any legacy cache. */
export async function clearActivityCache(): Promise<void> {
  try {
    localStorage.removeItem(LEGACY_CACHE_KEY)
    localStorage.removeItem(LEGACY_CACHE_TIME_KEY)
  } catch {
    // ignore
  }
  const idb = getStore()
  if (!idb) return
  try {
    await clear(idb)
  } catch (error) {
    warn('clear', error)
  }
}

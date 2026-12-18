# Upgrade Backlog — technical, performance & security

Follow-up to `docs/IMPROVEMENT_PROPOSALS.md`. That review is now partly done: design tokens,
sport icons, the reactive mobile breakpoint, incremental sync, parallel paging, the retry and
rate-limit interceptor, and single-flight token refresh have all shipped. The `improve-UI` branch
then redesigned the UI (map-first layout, glass panel, dark basemap, chip filters, sync pill, new
popups and a bottom sheet on mobile).

This file lists what is **still open**. Each item can be done on its own in a separate
worktree/branch. Items are grouped and ordered by priority within each group.

Legend: **Effort** XS (< 1h) · S (½ day) · M (1–2 days) · L (> 2 days)

---

## P0 — Security

### SEC-1 · Client secret is shipped in the JS bundle — **M**

`src/config/strava.ts` reads `VITE_STRAVA_CLIENT_SECRET`. Every `VITE_*` variable ends up inside
the production bundle, so anyone can read the secret from `dist/assets/index-*.js`.

- Move `exchangeCodeForToken` and `_performRefresh` (`src/services/strava.ts`) behind a small
  serverless proxy (Cloudflare Worker / Netlify / Vercel function) that holds the secret.
- After deploying, **rotate** the Strava client secret, because the current one should be treated
  as leaked.
- Acceptance: `grep -r "client_secret" dist/` returns nothing.

### SEC-2 · Android keystore committed to git — **XS + history rewrite**

`KEY-NAME.keystore` has been tracked since `5a26c6c`. If it signs a published app, the signing key
is compromised.

- `git rm --cached KEY-NAME.keystore`, add `*.keystore` / `*.jks` to `.gitignore`.
- Rotate the key, or use Play App Signing with a new upload key. Optionally purge it from history
  with `git filter-repo`.

### SEC-3 · Tokens in `localStorage` — **S**

The access and refresh tokens sit in `localStorage`, so any XSS can read them. Once SEC-1 exists,
keep the refresh token in an `HttpOnly` cookie set by the proxy, and keep only the short-lived
access token in memory.

---

## P1 — Correctness bugs

### BUG-1 · `filteredActivities` mutates its source array — **XS**

`src/views/HomeView.vue` → `filteredActivities` calls `filtered.sort(...)`. With no filters active,
`filtered === activities.value`, so a computed property sorts reactive state in place. That
triggers the `{ deep: true }` watcher in `ActivityMap` and causes extra redraws. The service already
returns sorted data, so either drop the sort or use `[...filtered].sort()` / `toSorted()`.

### BUG-2 · Auth callback has no error handling — **S**

`src/views/AuthCallback.vue`:

- If `exchangeCodeForToken` rejects, the user is stuck on the "Connecting…" screen forever. Wrap
  it in try/catch and redirect with an error query param that `HomeView` turns into a toast.
- Remove the unused `tryOpenNativeApp` / `handleWebAuth` (this is the one current ESLint error)
  and the `console.log`s, including the one that logs the OAuth `code`.
- Use `route.query.code` instead of parsing `window.location.search`.
- Remove the duplicate `?code=` handling in `HomeView.handleAuthCallback`. The `/auth/callback`
  route is the single owner.

### BUG-3 · Capacitor deep links never fire — **XS**

`src/capacitor-deeplink.ts` is never imported, and it splits on `'amplify.com'`, which is left over
from a tutorial. Import it conditionally in `main.ts` (`if (Capacitor.isNativePlatform())`) and
parse the URL against `stravaConfig.redirectUri`.

### BUG-4 · Logging in as another athlete can briefly show the previous user's cache — **XS**

The cache is not keyed by athlete. Store `athlete.id` from the token response and namespace the
cache keys, or clear the cache on every successful `exchangeCodeForToken`.

---

## P1 — Map rendering performance

The UI branch kept the rendering pipeline as it was. These items make it scale to thousands of
activities.

### PERF-1 · Canvas renderer — **XS**

`L.map(..., { preferCanvas: true })`. One `<canvas>` instead of one SVG `<path>` per activity.
Pan, zoom and hover get much smoother once there are more than about 500 routes. Check that
hover/click hit-testing still works, since Leaflet supports it on canvas.

### PERF-2 · Stop rebuilding every layer on every change — **S**

`ActivityMap.addActivitiesToMap` calls `clearLayers()` and rebuilds every polyline and popup when:

- `activities` changes (watched with `{ deep: true }` over thousands of objects),
- a filter chip is toggled,
- the marker toggle is flipped.

Instead:

- Build each polyline once per activity id and keep it in the existing `polylinesById` map. A
  filter change should only `addLayer` / `removeLayer` the difference.
- Put start markers in their own `LayerGroup`, so the toggle becomes `map.addLayer(markers)` /
  `removeLayer` with no rebuild.
- Replace `deep: true` with a shallow watcher. The array is replaced, not mutated, once BUG-1 is
  fixed.

### PERF-3 · Decode polylines once — **S**

`decodePolyline` runs for every activity on every redraw. Cache the decoded coordinates next to
the activity: in a `WeakMap<StravaActivity, LatLng[]>`, or persisted together with INFRA-1.

### PERF-4 · Lazy popups — **XS**

Each polyline gets `bindPopup(html)` with a pre-rendered HTML string, which means N template
strings per redraw. Use `bindPopup(() => activityPopup(activity))` (a lazy content function) so
the HTML is built only when a popup opens.

### PERF-5 · Simplify geometry at low zoom — **XS**

Pass `smoothFactor: 1.5–2` to `L.polyline`. This cuts rendered vertices noticeably when zoomed out,
and nobody can see the difference.

### PERF-6 · Virtualise the activity list — **S**

`ActivityList` renders one card per activity. With 2,000+ activities that means thousands of DOM
nodes inside a `backdrop-filter` panel, which is expensive to paint. Use
`@tanstack/vue-virtual` or `vue-virtual-scroller`. Keep the `data-activity-id` scroll-into-view
behaviour: with virtualisation it becomes `virtualizer.scrollToIndex`.

### PERF-7 · Debounce search — **XS**

Every keystroke re-filters the list, rebuilds the map (PERF-2) and recalculates totals. Debounce
`searchQuery` by about 150 ms (`useDebounceFn` or a small custom ref).

---

## P2 — Data & offline

### INFRA-1 · Move the activity cache to IndexedDB — **M**

`localStorage` is synchronous and capped at about 5 MB. A few thousand activities with polylines
can hit `QuotaExceededError`, which `writeCache` swallows: the cache silently stops working and
every load becomes a cold sync. Use `idb-keyval` (tiny) or `dexie`, store one record per activity,
and only write the activities that changed.

### INFRA-2 · Stream sync progress into the map — **S**

The UI now shows "Syncing · N activities" through `onProgress`, but activities only reach the map
once the whole sync finishes. Have `onProgress` also return the newly ingested page, so the map
and list fill in progressively on a cold sync.

### INFRA-3 · PWA completeness — **S**

- Icons: `pwa-192x192.png`, `pwa-512x512.png`, `apple-touch-icon.png` and a maskable icon are
  referenced but missing (`public/icons-needed.txt`).
- Add `workbox.navigateFallback: '/index.html'` so `/auth/callback` works with the SPA history
  mode when served from the service worker.
- Runtime-cache map tiles (`StaleWhileRevalidate`, max ~500 entries, 30 days) so recently viewed
  areas work offline. The basemap now comes from `server.arcgisonline.com` (Esri Canvas).
- Add `woff2` to `globPatterns`, or rely on runtime caching, so the Inter font works offline.
- Manifest `background_color` / `theme_color` should match the new neutral header (`#ffffff` /
  `#0b0d10`).

### INFRA-4 · Leaflet default marker assets from a CDN — **XS**

`ActivityMap.vue` points `L.Icon.Default` at the Leaflet **1.7.1** CDN, while the app uses 1.9.
All markers are `divIcon`s now, so either delete the override or import the images through Vite.

---

## P2 — Architecture & DX

### ARCH-1 · Pinia stores for auth and activities — **M**

`StravaService` is created separately in `HomeView` and `AuthCallback`, and all app state (auth,
activities, filters, selection, sync progress) lives in `HomeView`. Move it into
`useAuthStore` and `useActivitiesStore`. Benefits:

- `AuthCallback` and `HomeView` share one service and one token state.
- Filters and selection survive navigation, and could be synced to the URL query
  (`?type=Run&q=col&id=123`) so views can be shared.
- It removes the `<Teleport to=".header-right">` coupling: `App.vue` can render the header actions
  straight from the stores.

### ARCH-2 · Code-split Leaflet — **XS**

Leaflet plus the map component make up a large share of the 330 kB bundle, and the logged-out hero
never needs it. Use `defineAsyncComponent(() => import('@/components/ActivityMap.vue'))`.

### ARCH-3 · Dead code & dependency hygiene — **XS**

- Delete `src/stores/counter.ts` and the unused `encodePolyline` (or keep it only for tests).
- Remove the unused `vue-leaflet` dependency.
- Move `@capacitor/cli` to `devDependencies`.
- `npm audit` currently reports vulnerabilities, so run `npm audit fix` and check what changes.
- `ACTIVITY_COLORS` has no colour for `Kayaking`, `AlpineSki`, etc., even though they have icon
  aliases. They fall back to brand orange and look like rides.

### ARCH-4 · Tests — **M**

There are none. Suggested baseline:

- **Vitest:** `utils/format.ts` (pace and rounding edge cases), `utils/polyline.ts` (round-trip),
  `stravaClient` retry and backoff (fake timers + mocked adapter), and
  `StravaService.fetchAllActivitiesAndCache` paging and dedupe.
- **Playwright:** seed `localStorage` with a fake token and cached activities, then check that
  list, map, filters and selection work. A seeding helper that already works this way was used to
  screenshot this redesign; it is easy to recreate.

### ARCH-5 · CI — **S**

There is no `.github/workflows` directory. Add a workflow that runs `npm ci`, `lint`,
`type-check`, `build` and (later) `test` on PRs. Also add `vue-tsc` / `eslint` to pre-commit,
which today only runs Prettier and generic hooks.

### ARCH-6 · Localisation & units — **S**

`formatDate` hardcodes `en-US`, and every distance is metric. Add a settings toggle for km/mi and
derive the locale from `navigator.language`. The new `utils/format.ts` is the single place to
change.

---

## P3 — Feature ideas (nice to have)

- **Heatmap mode:** draw every route at low opacity with additive blending on canvas, the classic
  "personal heatmap" look. Needs PERF-1 first.
- **Date-range filter / year chips:** "2026", "2025", and so on, next to the type chips.
- **Elevation profile** in the popup or a detail drawer, using `getActivityStream` (already
  implemented in the service, but unused).
- **Rate-limit toast:** `StravaService.onRateLimit` is wired up but nothing in the UI listens to
  it. Show a gentle warning when usage is above 80%.
- **Basemap switcher:** light / dark / satellite (Esri World Imagery) in the map controls.

---

## Suggested worktree order

1. `fix/security-secrets`: SEC-1, SEC-2 (blocks a public deploy)
2. `fix/auth-callback`: BUG-2, BUG-3, BUG-4
3. `perf/map-rendering`: BUG-1, PERF-1 … PERF-5, PERF-7
4. `perf/virtual-list`: PERF-6
5. `feat/indexeddb-cache`: INFRA-1, INFRA-2
6. `chore/pwa`: INFRA-3, INFRA-4
7. `refactor/stores`: ARCH-1, ARCH-2
8. `chore/hygiene-tests-ci`: ARCH-3, ARCH-4, ARCH-5

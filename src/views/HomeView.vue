<template>
  <Teleport to=".header-right">
    <div v-if="isAuthenticated" class="auth-controls">
      <button
        @click="handleRefresh"
        class="header-button icon-only refresh-button"
        :class="{ spinning: loading }"
        :disabled="loading"
        :title="loading ? 'Syncing…' : 'Sync new activities'"
        :aria-label="loading ? 'Syncing activities' : 'Sync new activities'"
        type="button"
      >
        <svg
          viewBox="0 0 24 24"
          width="18"
          height="18"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
          focusable="false"
        >
          <path d="M20 11a8.1 8.1 0 0 0 -15.5 -2m-.5 -4v4h4" />
          <path d="M4 13a8.1 8.1 0 0 0 15.5 2m.5 4v-4h-4" />
        </svg>
      </button>
      <button @click="handleLogout" class="header-button logout-button" type="button">
        <svg
          viewBox="0 0 24 24"
          width="16"
          height="16"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
          focusable="false"
        >
          <path
            d="M14 8v-2a2 2 0 0 0 -2 -2h-7a2 2 0 0 0 -2 2v12a2 2 0 0 0 2 2h7a2 2 0 0 0 2 -2v-2"
          />
          <path d="M9 12h12l-3 -3" />
          <path d="M18 15l3 -3" />
        </svg>
        <span class="logout-label">Log out</span>
      </button>
    </div>
  </Teleport>

  <Transition name="toast">
    <div v-if="error" class="error-toast" role="alert">
      <svg
        viewBox="0 0 24 24"
        width="18"
        height="18"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M12 9v4" />
        <path
          d="M10.363 3.591l-8.106 13.534a1.914 1.914 0 0 0 1.636 2.871h16.214a1.914 1.914 0 0 0 1.636 -2.87l-8.106 -13.536a1.914 1.914 0 0 0 -3.274 0z"
        />
        <path d="M12 16h.01" />
      </svg>
      <p>{{ error }}</p>
      <button @click="error = null" class="error-close" type="button" aria-label="Dismiss error">
        ×
      </button>
    </div>
  </Transition>

  <main class="app-main">
    <div v-if="!isAuthenticated" class="auth-prompt">
      <div class="auth-prompt-bg" aria-hidden="true">
        <span class="auth-prompt-blob auth-prompt-blob--a"></span>
        <span class="auth-prompt-blob auth-prompt-blob--b"></span>
        <div class="auth-prompt-grid"></div>
        <svg class="auth-prompt-routes" viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice">
          <path
            class="route route--a"
            d="M-20 620 C 140 560, 220 680, 360 600 S 560 420, 700 470 S 900 640, 1040 540 S 1180 380, 1240 420"
          />
          <path
            class="route route--b"
            d="M-40 260 C 120 320, 200 180, 340 220 S 520 360, 660 300 S 860 120, 1000 180 S 1160 300, 1260 240"
          />
          <path
            class="route route--c"
            d="M180 840 C 220 700, 120 600, 240 520 S 420 460, 460 360 S 420 180, 560 120 S 760 60, 820 -40"
          />
        </svg>
      </div>

      <div class="auth-prompt-content">
        <div class="auth-prompt-badge">
          <span class="auth-prompt-badge-dot" aria-hidden="true"></span>
          <span>Your adventures, on the map</span>
        </div>

        <h2 class="auth-prompt-title">
          Every ride, run and hike
          <span class="auth-prompt-title-accent">in one place.</span>
        </h2>

        <p class="auth-prompt-subtitle">
          Connect your Strava account to see your whole activity history on a single interactive map
          — routes, distance, elevation and more.
        </p>

        <button
          @click="authenticateWithStrava"
          class="auth-button large"
          :disabled="loading"
          type="button"
        >
          <svg
            class="auth-button-icon"
            viewBox="0 0 24 24"
            width="18"
            height="18"
            fill="currentColor"
            aria-hidden="true"
          >
            <path
              d="M15.387 17.944l-2.089-4.116h-3.065L15.387 24l5.15-10.172h-3.066M9.644 10.72L12.538 5l2.87 5.72h3.18L12.538 0 6.4 10.72h3.244"
            />
          </svg>
          <span>{{ loading ? 'Connecting…' : 'Connect with Strava' }}</span>
        </button>

        <div class="auth-features">
          <div v-for="feature in authFeatures" :key="feature.type" class="feature">
            <span
              class="feature-icon"
              :style="{ '--feature-color': getActivityColor(feature.type) }"
              aria-hidden="true"
            >
              <ActivityIcon :type="feature.type" :size="20" decorative />
            </span>
            <div class="feature-text">
              <h3>{{ feature.title }}</h3>
              <p>{{ feature.description }}</p>
            </div>
          </div>
        </div>

        <p class="auth-prompt-footnote">
          <svg
            viewBox="0 0 24 24"
            width="14"
            height="14"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path
              d="M5 13a2 2 0 0 1 2 -2h10a2 2 0 0 1 2 2v6a2 2 0 0 1 -2 2h-10a2 2 0 0 1 -2 -2v-6z"
            />
            <path d="M8 11v-4a4 4 0 1 1 8 0v4" />
          </svg>
          Read-only access. Your activities stay in your browser.
        </p>
      </div>
    </div>

    <div v-else class="app-content">
      <div class="map-area">
        <ActivityMap
          :activities="filteredActivities"
          :loading="loading && activities.length === 0"
          :selected-activity="selectedActivity"
          :inset-left="isMobile ? 0 : panelInset"
          @activity-selected="handleActivitySelected"
          @selection-cleared="selectedActivity = null"
        />

        <Transition name="pill">
          <div v-if="syncLabel" class="sync-pill" role="status" aria-live="polite">
            <span class="sync-pill-dot" aria-hidden="true"></span>
            {{ syncLabel }}
          </div>
        </Transition>
      </div>

      <aside
        class="activity-panel"
        :class="{ 'mobile-open': showMobileList }"
        :inert="isMobile && !showMobileList ? true : undefined"
      >
        <button
          v-if="isMobile"
          class="sheet-handle"
          type="button"
          aria-label="Close activity list"
          @click="showMobileList = false"
        >
          <span></span>
        </button>
        <ActivityList
          :activities="activities"
          :filtered-activities="filteredActivities"
          :selected-activity="selectedActivity"
          :loading="loading"
          v-model:selected-type="selectedType"
          v-model:search-query="searchQuery"
          @activity-selected="handleActivitySelected"
        />
      </aside>

      <button
        v-if="isMobile && !showMobileList"
        class="sheet-fab"
        type="button"
        :aria-expanded="showMobileList"
        @click="showMobileList = true"
      >
        <svg
          viewBox="0 0 24 24"
          width="18"
          height="18"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M9 6l11 0" />
          <path d="M9 12l11 0" />
          <path d="M9 18l11 0" />
          <path d="M5 6l0 .01" />
          <path d="M5 12l0 .01" />
          <path d="M5 18l0 .01" />
        </svg>
        <span>{{ formatNumber(filteredActivities.length) }} activities</span>
      </button>

      <Transition name="fade">
        <div
          v-if="showMobileList && isMobile"
          class="mobile-overlay"
          @click="showMobileList = false"
        ></div>
      </Transition>
    </div>
  </main>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import ActivityMap from '@/components/ActivityMap.vue'
import ActivityList from '@/components/ActivityList.vue'
import ActivityIcon from '@/components/ActivityIcon.vue'
import {
  StravaService,
  type StravaActivity,
  type GetCachedActivitiesOptions,
  type SyncProgress,
} from '@/services/strava'
import { stravaConfig } from '@/config/strava'
import { getActivityColor } from '@/utils/activityStyle'
import { useIsMobile } from '@/composables/useMediaQuery'
import { formatNumber } from '@/utils/format'

const authFeatures = [
  {
    type: 'Ride',
    title: 'Every ride, mapped',
    description: 'Road, gravel or MTB — every route you’ve ridden.',
  },
  {
    type: 'Run',
    title: 'Runs at a glance',
    description: 'Filter, search and fly to any activity.',
  },
  {
    type: 'Hike',
    title: 'Hikes & adventures',
    description: 'Distance and elevation for every outing.',
  },
]

// App state
const activities = ref<StravaActivity[]>([])
const selectedActivity = ref<number | null>(null)
const loading = ref(false)
const isAuthenticated = ref(false)
const showMobileList = ref(false)
const error = ref<string | null>(null)
const syncProgress = ref<SyncProgress | null>(null)

// Left inset of the floating panel on desktop, so the map frames
// routes in the visible area instead of behind the panel.
const panelInset = 380 + 16 * 2

// Filter state
const selectedType = ref('')
const searchQuery = ref('')

// The input stays bound to `searchQuery`; filtering uses a debounced copy
// so typing doesn't re-filter the list and redraw the map on every key.
const SEARCH_DEBOUNCE_MS = 150
const debouncedSearchQuery = ref('')
let searchDebounceTimer: ReturnType<typeof setTimeout> | undefined
watch(searchQuery, (value) => {
  clearTimeout(searchDebounceTimer)
  // Clearing the search applies immediately.
  if (!value.trim()) {
    debouncedSearchQuery.value = value
    return
  }
  searchDebounceTimer = setTimeout(() => {
    debouncedSearchQuery.value = value
  }, SEARCH_DEBOUNCE_MS)
})
onUnmounted(() => clearTimeout(searchDebounceTimer))

// Initialize Strava service
const stravaService = new StravaService(stravaConfig)

// Check authentication status
const checkAuthStatus = () => {
  isAuthenticated.value = stravaService.isAuthenticated()
}

// Handle Strava authentication
const authenticateWithStrava = () => {
  const authUrl = stravaService.getAuthUrl()
  window.location.href = authUrl
}

// AuthCallback redirects here with `?auth_error=<message>` when sign-in fails.
// Read it once, then drop it from the URL so a reload doesn't show it again.
const route = useRoute()
const router = useRouter()
const consumeAuthError = (): string | null => {
  const raw = route.query.auth_error
  const message = (Array.isArray(raw) ? raw[0] : raw) ?? null
  if (raw !== undefined) {
    const query = { ...route.query }
    delete query.auth_error
    router.replace({ query })
  }
  return message
}

// Load activities from cache or Strava.
const loadActivities = async (options: GetCachedActivitiesOptions = {}) => {
  if (!isAuthenticated.value) return
  try {
    loading.value = true
    error.value = null
    syncProgress.value = null
    activities.value = await stravaService.getCachedActivities({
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
      isAuthenticated.value = false
      activities.value = []
      await stravaService.logout()
    }
  } finally {
    loading.value = false
    syncProgress.value = null
  }
}

const syncLabel = computed(() => {
  if (!loading.value) return null
  if (syncProgress.value) {
    return `Syncing · ${formatNumber(syncProgress.value.activitiesKnown)} activities`
  }
  return activities.value.length > 0 ? 'Checking for new activities…' : 'Syncing with Strava…'
})

// Warm refresh: bypass the cache TTL and fetch only activities newer
// than the newest one we already have (incremental sync).
const handleRefresh = () => loadActivities({ forceIncremental: true })

// Handle activity selection
const handleActivitySelected = (activity: StravaActivity) => {
  selectedActivity.value = activity.id
  if (isMobile.value) {
    showMobileList.value = false
  }
}

// Handle logout
const handleLogout = async () => {
  await stravaService.logout()
  isAuthenticated.value = false
  activities.value = []
  selectedActivity.value = null
  error.value = null
}

// Reactive mobile breakpoint — stays in sync with the
// `@media (max-width: 768px)` rules via `useMediaQuery`.
const isMobile = useIsMobile()

// Newest first. Sorts a copy (never the reactive source) and only re-runs
// when the activities themselves change, not on every filter change.
const sortedActivities = computed(() =>
  [...activities.value].sort(
    (a, b) => new Date(b.start_date).getTime() - new Date(a.start_date).getTime(),
  ),
)

// Filter activities based on type and search query. `filter` keeps the
// sorted order.
const filteredActivities = computed(() => {
  let filtered = sortedActivities.value

  if (selectedType.value) {
    filtered = filtered.filter((activity) => activity.type === selectedType.value)
  }

  if (debouncedSearchQuery.value.trim()) {
    const query = debouncedSearchQuery.value.toLowerCase().trim()
    filtered = filtered.filter((activity) => activity.name.toLowerCase().includes(query))
  }

  return filtered
})

// Initialize app
onMounted(async () => {
  checkAuthStatus()

  const authError = consumeAuthError()
  // loadActivities() resets `error` synchronously, so start it before showing the auth error.
  const initialLoad = isAuthenticated.value ? loadActivities() : undefined
  if (authError) error.value = authError
  await initialLoad
})
</script>

<style scoped>
.app-main {
  flex: 1;
  min-height: 0;
  position: relative;
  overflow: hidden;
}

/* ---------------- Header controls ---------------- */
.auth-controls {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

.refresh-button.spinning svg {
  animation: refresh-spin 1s linear infinite;
}

@keyframes refresh-spin {
  to {
    transform: rotate(360deg);
  }
}

/* ---------------- Error toast ---------------- */
.error-toast {
  position: fixed;
  top: calc(var(--header-height) + env(safe-area-inset-top) + var(--space-3));
  left: 50%;
  transform: translateX(-50%);
  z-index: var(--z-control);
  display: flex;
  align-items: center;
  gap: var(--space-3);
  max-width: min(560px, calc(100vw - 2 * var(--space-4)));
  padding: var(--space-3) var(--space-3) var(--space-3) var(--space-4);
  background: var(--color-surface-2);
  color: var(--color-text);
  border: 1px solid color-mix(in srgb, var(--color-danger) 35%, var(--color-border));
  border-left: 4px solid var(--color-danger);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-float);
  font-size: var(--font-size-sm);
}

.error-toast > svg {
  color: var(--color-danger);
  flex-shrink: 0;
}

.error-toast p {
  flex: 1;
}

.error-close {
  background: none;
  border: none;
  color: var(--color-text-muted);
  font-size: var(--font-size-xl);
  line-height: 1;
  cursor: pointer;
  width: 28px;
  height: 28px;
  border-radius: var(--radius-full);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transition: background-color var(--duration-fast) var(--ease-out);
}

.error-close:hover {
  background: var(--color-surface);
  color: var(--color-text);
}

.toast-enter-active,
.toast-leave-active {
  transition:
    opacity var(--duration-base) var(--ease-out),
    transform var(--duration-base) var(--ease-out);
}

.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translate(-50%, -8px);
}

/* ---------------- Auth button ---------------- */
.auth-button {
  background: var(--gradient-brand);
  color: var(--color-text-inverse);
  border: none;
  padding: var(--space-3) var(--space-5);
  border-radius: var(--radius-full);
  font-weight: 600;
  font-family: inherit;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  transition:
    transform var(--duration-fast) var(--ease-out),
    box-shadow var(--duration-fast) var(--ease-out),
    filter var(--duration-fast) var(--ease-out);
  box-shadow: var(--shadow-brand);
}

.auth-button:hover:not(:disabled) {
  transform: translateY(-2px);
  filter: brightness(1.05);
  box-shadow: 0 14px 32px rgba(252, 76, 2, 0.4);
}

.auth-button:active:not(:disabled) {
  transform: translateY(0);
}

.auth-button:disabled {
  opacity: 0.6;
  cursor: not-allowed;
  box-shadow: none;
}

.auth-button.large {
  padding: var(--space-4) var(--space-6);
  font-size: var(--font-size-lg);
  margin-top: var(--space-2);
}

.auth-button-icon {
  flex-shrink: 0;
}

/* ---------------- Auth prompt (hero) ---------------- */
.auth-prompt {
  position: relative;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--color-text);
  text-align: center;
  padding: var(--space-6);
  overflow-y: auto;
  background: linear-gradient(180deg, var(--color-bg) 0%, var(--color-surface) 100%);
}

.auth-prompt-bg {
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: hidden;
}

.auth-prompt-grid {
  position: absolute;
  inset: 0;
  background-image:
    linear-gradient(var(--color-border) 1px, transparent 1px),
    linear-gradient(90deg, var(--color-border) 1px, transparent 1px);
  background-size: 48px 48px;
  opacity: 0.5;
  mask-image: radial-gradient(ellipse at center, #000 0%, transparent 70%);
  -webkit-mask-image: radial-gradient(ellipse at center, #000 0%, transparent 70%);
}

.auth-prompt-routes {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  /* Keep the routes to the edges so they never cross the headline. */
  mask-image: radial-gradient(ellipse 55% 60% at center, transparent 35%, #000 85%);
  -webkit-mask-image: radial-gradient(ellipse 55% 60% at center, transparent 35%, #000 85%);
}

.route {
  fill: none;
  stroke-width: 3;
  stroke-linecap: round;
  stroke-dasharray: 2400;
  stroke-dashoffset: 2400;
  opacity: 0.45;
  animation: route-draw 4.5s var(--ease-out) forwards;
}

.route--a {
  stroke: var(--color-activity-ride, #fc4c02);
}

.route--b {
  stroke: var(--color-activity-run, #a518a3);
  animation-delay: 0.6s;
}

.route--c {
  stroke: var(--color-activity-hike, #8b6914);
  animation-delay: 1.2s;
}

@keyframes route-draw {
  to {
    stroke-dashoffset: 0;
  }
}

.auth-prompt-blob {
  position: absolute;
  border-radius: var(--radius-full);
  filter: blur(90px);
  opacity: 0.5;
}

.auth-prompt-blob--a {
  top: -120px;
  left: -120px;
  width: 420px;
  height: 420px;
  background: radial-gradient(circle, #ff8a3d 0%, rgba(255, 138, 61, 0) 70%);
}

.auth-prompt-blob--b {
  bottom: -140px;
  right: -140px;
  width: 460px;
  height: 460px;
  background: radial-gradient(circle, #fc4c02 0%, rgba(252, 76, 2, 0) 70%);
}

.auth-prompt-content {
  position: relative;
  z-index: 1;
  max-width: 760px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-4);
  margin: auto;
}

.auth-prompt-badge {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  padding: 6px var(--space-3);
  background: var(--glass-bg);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  color: var(--color-text);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-full);
  font-size: var(--font-size-sm);
  font-weight: 500;
  box-shadow: var(--shadow-sm);
}

.auth-prompt-badge-dot {
  width: 8px;
  height: 8px;
  border-radius: var(--radius-full);
  background: var(--color-brand);
  box-shadow: 0 0 0 4px color-mix(in srgb, var(--color-brand) 20%, transparent);
}

.auth-prompt-title {
  margin: 0;
  font-size: clamp(2.25rem, 6vw, 4rem);
  font-weight: 800;
  line-height: 1.05;
  letter-spacing: -0.035em;
  color: var(--color-text);
  max-width: 16ch;
}

.auth-prompt-title-accent {
  display: block;
  background: var(--gradient-brand);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}

.auth-prompt-subtitle {
  margin: 0;
  font-size: var(--font-size-lg);
  color: var(--color-text-muted);
  max-width: 50ch;
  line-height: 1.55;
}

.auth-features {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--space-3);
  width: 100%;
  margin-top: var(--space-5);
}

.feature {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--space-3);
  padding: var(--space-4);
  background: var(--glass-bg);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  text-align: left;
  transition:
    transform var(--duration-fast) var(--ease-out),
    box-shadow var(--duration-fast) var(--ease-out);
}

.feature:hover {
  transform: translateY(-2px);
  box-shadow: var(--shadow-md);
}

.feature-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  border-radius: var(--radius-md);
  color: var(--feature-color);
  background: color-mix(in srgb, var(--feature-color) 14%, transparent);
}

.feature-text h3 {
  margin: 0 0 2px 0;
  font-size: var(--font-size-md);
  font-weight: 600;
  color: var(--color-text);
}

.feature-text p {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
  line-height: 1.45;
}

.auth-prompt-footnote {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  margin: 0;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

/* ---------------- App layout (map-first) ---------------- */
.app-content {
  height: 100%;
  position: relative;
}

.map-area {
  position: absolute;
  inset: 0;
}

.activity-panel {
  position: absolute;
  top: var(--panel-gap);
  left: var(--panel-gap);
  bottom: var(--panel-gap);
  width: var(--sidebar-width);
  z-index: var(--z-sidebar);
  display: flex;
  flex-direction: column;
  background: var(--glass-bg);
  backdrop-filter: saturate(180%) blur(var(--glass-blur));
  -webkit-backdrop-filter: saturate(180%) blur(var(--glass-blur));
  border: 1px solid var(--glass-border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-float);
  overflow: hidden;
}

/* ---------------- Sync pill ---------------- */
.sync-pill {
  position: absolute;
  top: var(--panel-gap);
  left: calc(var(--sidebar-width) + var(--panel-gap) * 2);
  right: 0;
  margin: 0 auto;
  width: max-content;
  z-index: var(--z-control);
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-4);
  border-radius: var(--radius-full);
  background: var(--glass-bg-strong);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid var(--glass-border);
  box-shadow: var(--shadow-float);
  font-size: var(--font-size-sm);
  font-weight: 500;
  color: var(--color-text);
  font-variant-numeric: tabular-nums;
}

.sync-pill-dot {
  width: 8px;
  height: 8px;
  border-radius: var(--radius-full);
  background: var(--color-brand);
  animation: sync-pulse 1.4s ease-in-out infinite;
}

@keyframes sync-pulse {
  0%,
  100% {
    box-shadow: 0 0 0 0 color-mix(in srgb, var(--color-brand) 50%, transparent);
  }
  50% {
    box-shadow: 0 0 0 6px color-mix(in srgb, var(--color-brand) 0%, transparent);
  }
}

.pill-enter-active,
.pill-leave-active,
.fade-enter-active,
.fade-leave-active {
  transition:
    opacity var(--duration-base) var(--ease-out),
    transform var(--duration-base) var(--ease-out);
}

.pill-enter-from,
.pill-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

/* ---------------- Mobile bottom sheet ---------------- */
.sheet-handle,
.sheet-fab {
  display: none;
}

.mobile-overlay {
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.35);
  z-index: var(--z-overlay);
}

@media (max-width: 768px) {
  .logout-label {
    display: none;
  }

  .logout-button {
    width: 36px;
    padding: 0;
  }

  .auth-prompt {
    padding: var(--space-5) var(--space-4);
    align-items: flex-start;
  }

  .auth-features {
    grid-template-columns: 1fr;
    margin-top: var(--space-3);
  }

  .feature {
    flex-direction: row;
    align-items: center;
    padding: var(--space-3);
  }

  .activity-panel {
    top: auto;
    left: 0;
    right: 0;
    bottom: 0;
    width: 100%;
    height: 82%;
    border-radius: var(--radius-lg) var(--radius-lg) 0 0;
    border-bottom: none;
    background: var(--glass-bg-strong);
    padding-bottom: env(safe-area-inset-bottom);
    transform: translateY(calc(100% + 24px));
    transition: transform 380ms var(--ease-out);
  }

  .activity-panel.mobile-open {
    transform: translateY(0);
  }

  .sheet-handle {
    display: flex;
    justify-content: center;
    align-items: center;
    flex-shrink: 0;
    height: 22px;
    width: 100%;
    background: none;
    border: none;
    cursor: pointer;
  }

  .sheet-handle span {
    width: 40px;
    height: 5px;
    border-radius: var(--radius-full);
    background: var(--color-border-strong);
  }

  .sheet-fab {
    position: absolute;
    left: 50%;
    bottom: calc(var(--space-5) + env(safe-area-inset-bottom));
    transform: translateX(-50%);
    z-index: var(--z-control);
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-3) var(--space-5);
    border: none;
    border-radius: var(--radius-full);
    background: var(--color-text);
    color: var(--color-bg);
    font: inherit;
    font-weight: 600;
    font-size: var(--font-size-sm);
    box-shadow: var(--shadow-float);
    cursor: pointer;
    font-variant-numeric: tabular-nums;
  }

  .sheet-fab:active {
    transform: translateX(-50%) scale(0.97);
  }

  .sync-pill {
    left: 0;
    top: var(--space-3);
  }
}
</style>

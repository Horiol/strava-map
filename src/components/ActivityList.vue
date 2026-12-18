<template>
  <div class="activity-list">
    <div class="list-header">
      <div class="list-title-row">
        <h2>Activities</h2>
        <span class="count-badge" v-if="activities.length > 0">
          <template v-if="filteredActivities.length !== activities.length">
            {{ formatNumber(filteredActivities.length) }} of
          </template>
          {{ formatNumber(activities.length) }}
        </span>
      </div>

      <dl class="summary-grid" v-if="activities.length > 0">
        <div class="summary-tile">
          <dt>Distance</dt>
          <dd>{{ formatNumber(totals.distance / 1000) }}<small>km</small></dd>
        </div>
        <div class="summary-tile">
          <dt>Moving time</dt>
          <dd>{{ formatHours(totals.time) }}<small>h</small></dd>
        </div>
        <div class="summary-tile">
          <dt>Elevation</dt>
          <dd>{{ formatNumber(totals.elevation) }}<small>m</small></dd>
        </div>
      </dl>

      <div class="search-field">
        <svg
          class="search-icon"
          viewBox="0 0 24 24"
          width="16"
          height="16"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M10 10m-7 0a7 7 0 1 0 14 0a7 7 0 1 0 -14 0" />
          <path d="M21 21l-6 -6" />
        </svg>
        <input
          v-model="searchQuery"
          type="search"
          placeholder="Search activities"
          class="activity-search"
          aria-label="Search activities by name"
        />
        <button
          v-if="searchQuery"
          type="button"
          class="search-clear"
          aria-label="Clear search"
          @click="searchQuery = ''"
        >
          ×
        </button>
      </div>

      <div
        v-if="typeOptions.length > 1"
        class="type-chips"
        role="group"
        aria-label="Filter by activity type"
      >
        <button
          type="button"
          class="chip"
          :class="{ active: selectedType === '' }"
          :aria-pressed="selectedType === ''"
          @click="selectedType = ''"
        >
          All
        </button>
        <button
          v-for="option in typeOptions"
          :key="option.type"
          type="button"
          class="chip"
          :class="{ active: selectedType === option.type }"
          :style="{ '--chip-color': getActivityColor(option.type) }"
          :aria-pressed="selectedType === option.type"
          @click="selectedType = selectedType === option.type ? '' : option.type"
        >
          <ActivityIcon :type="option.type" :size="14" decorative />
          {{ humanizeType(option.type) }}
          <span class="chip-count">{{ option.count }}</span>
        </button>
      </div>
    </div>

    <ul v-if="loading && activities.length === 0" class="activity-items" aria-busy="true">
      <li v-for="n in 6" :key="n" class="skeleton-card" aria-hidden="true">
        <span class="skeleton skeleton-icon"></span>
        <div class="skeleton-body">
          <span class="skeleton skeleton-line" style="width: 70%"></span>
          <span class="skeleton skeleton-line" style="width: 40%"></span>
          <span class="skeleton skeleton-line" style="width: 85%"></span>
        </div>
      </li>
    </ul>

    <div v-else-if="filteredActivities.length > 0" ref="listEl" class="activity-items virtual">
      <ul class="virtual-list" :style="{ height: `${totalSize}px` }">
        <li
          v-for="{ activity, row } in virtualRows"
          :key="activity.id"
          :ref="measureRow"
          :data-index="row.index"
          class="virtual-row"
          :style="{ transform: `translateY(${row.start}px)` }"
          :aria-setsize="filteredActivities.length"
          :aria-posinset="row.index + 1"
        >
          <div
            class="activity-card"
            :class="{ selected: selectedActivity === activity.id }"
            :data-activity-id="activity.id"
            :style="{ '--activity-color': getActivityColor(activity.type) }"
            role="button"
            tabindex="0"
            :aria-pressed="selectedActivity === activity.id"
            @click="$emit('activitySelected', activity)"
            @keydown.enter.prevent="$emit('activitySelected', activity)"
            @keydown.space.prevent="$emit('activitySelected', activity)"
          >
            <span class="card-icon" :title="activity.type">
              <ActivityIcon :type="activity.type" :size="20" decorative />
            </span>

            <div class="card-body">
              <div class="card-top">
                <h3 class="activity-name">{{ activity.name }}</h3>
                <a
                  :href="`https://www.strava.com/activities/${activity.id}`"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="strava-link"
                  :aria-label="`Open ${activity.name} on Strava`"
                  title="Open on Strava"
                  @click.stop
                  @keydown.stop
                >
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M12 6h-6a2 2 0 0 0 -2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2 -2v-6" />
                    <path d="M11 13l9 -9" />
                    <path d="M15 4h5v5" />
                  </svg>
                </a>
              </div>
              <p class="card-meta">
                <span class="card-type">{{ humanizeType(activity.type) }}</span>
                <span aria-hidden="true">·</span>
                <time :datetime="activity.start_date">{{ formatDate(activity.start_date) }}</time>
              </p>

              <dl class="card-stats">
                <div class="card-stat">
                  <dt>Distance</dt>
                  <dd>{{ formatDistance(activity.distance, 2) }}</dd>
                </div>
                <div class="card-stat">
                  <dt>Time</dt>
                  <dd>{{ formatDuration(activity.moving_time) }}</dd>
                </div>
                <div class="card-stat">
                  <dt>{{ formatSpeedOrPace(activity.average_speed, activity.type).label }}</dt>
                  <dd>{{ formatSpeedOrPace(activity.average_speed, activity.type).value }}</dd>
                </div>
                <div v-if="activity.total_elevation_gain > 0" class="card-stat">
                  <dt>Elev.</dt>
                  <dd>{{ formatElevation(activity.total_elevation_gain) }}</dd>
                </div>
              </dl>
            </div>
          </div>
        </li>
      </ul>
    </div>

    <div v-else-if="activities.length === 0 && !loading" class="empty-state">
      <span class="empty-icon" aria-hidden="true">
        <ActivityIcon type="Hike" :size="28" decorative />
      </span>
      <h3>No activities yet</h3>
      <p>Activities with a GPS route will show up here once they're synced from Strava.</p>
    </div>

    <div v-else-if="!loading" class="empty-state">
      <span class="empty-icon" aria-hidden="true">
        <svg
          viewBox="0 0 24 24"
          width="28"
          height="28"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path d="M10 10m-7 0a7 7 0 1 0 14 0a7 7 0 1 0 -14 0" />
          <path d="M21 21l-6 -6" />
        </svg>
      </span>
      <h3>No matches</h3>
      <p>Try a different search or activity type.</p>
      <button type="button" class="reset-button" @click="resetFilters">Clear filters</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch, type ComponentPublicInstance } from 'vue'
import { useVirtualizer } from '@tanstack/vue-virtual'
import type { StravaActivity } from '@/services/strava'
import { formatDate } from '@/utils/date'
import {
  formatDistance,
  formatDuration,
  formatElevation,
  formatNumber,
  formatSpeedOrPace,
  formatHours,
} from '@/utils/format'
import { getActivityColor } from '@/utils/activityStyle'
import ActivityIcon from '@/components/ActivityIcon.vue'

interface Props {
  activities: StravaActivity[]
  filteredActivities: StravaActivity[]
  selectedActivity?: number | null
  loading?: boolean
  selectedType: string
  searchQuery: string
}

const props = withDefaults(defineProps<Props>(), {
  selectedActivity: null,
  loading: false,
})

const emit = defineEmits<{
  activitySelected: [activity: StravaActivity]
  'update:selectedType': [value: string]
  'update:searchQuery': [value: string]
}>()

const listEl = ref<HTMLElement | null>(null)

/** Vertical padding / gap of the scroll container, in px (mirrors --space-2 and the 2px gap). */
const LIST_PADDING = 8
const ROW_GAP = 2

// Only the cards in (and just around) the viewport are rendered. Card heights vary (the elevation
// stat is optional and stats can wrap), so rows are measured after render via `measureElement`.
const virtualizer = useVirtualizer(
  computed(() => ({
    count: props.filteredActivities.length,
    getScrollElement: () => listEl.value,
    estimateSize: () => 96,
    getItemKey: (index: number) => props.filteredActivities[index]?.id ?? index,
    overscan: 6,
    gap: ROW_GAP,
    paddingStart: LIST_PADDING,
    paddingEnd: LIST_PADDING,
    scrollPaddingStart: LIST_PADDING,
    scrollPaddingEnd: LIST_PADDING,
  })),
)

const totalSize = computed(() => virtualizer.value.getTotalSize())

const virtualRows = computed(() =>
  virtualizer.value.getVirtualItems().flatMap((row) => {
    const activity = props.filteredActivities[row.index]
    return activity ? [{ row, activity }] : []
  }),
)

const measureRow = (el: Element | ComponentPublicInstance | null) => {
  if (el instanceof Element) virtualizer.value.measureElement(el)
}

const selectedType = computed({
  get: () => props.selectedType,
  set: (value) => emit('update:selectedType', value),
})

const searchQuery = computed({
  get: () => props.searchQuery,
  set: (value) => emit('update:searchQuery', value),
})

/** Activity types present in the data, most frequent first. */
const typeOptions = computed(() => {
  const counts = new Map<string, number>()
  for (const activity of props.activities) {
    counts.set(activity.type, (counts.get(activity.type) ?? 0) + 1)
  }
  return Array.from(counts, ([type, count]) => ({ type, count })).sort(
    (a, b) => b.count - a.count || a.type.localeCompare(b.type),
  )
})

/** Totals for the currently visible (filtered) activities. */
const totals = computed(() => {
  let distance = 0
  let time = 0
  let elevation = 0
  for (const activity of props.filteredActivities) {
    distance += activity.distance
    time += activity.moving_time
    elevation += activity.total_elevation_gain
  }
  return { distance, time, elevation }
})

/** "MountainBikeRide" → "Mountain Bike Ride". */
const humanizeType = (type: string) => type.replace(/([a-z])([A-Z])/g, '$1 $2')

const resetFilters = () => {
  selectedType.value = ''
  searchQuery.value = ''
}

// A different filter means a different list: start again from the top.
watch([() => props.selectedType, () => props.searchQuery], () => {
  virtualizer.value.scrollToOffset(0)
})

// Keep the selected card visible when selection comes from the map. The card may not be rendered
// yet, so scroll by index rather than querying the DOM.
watch(
  () => props.selectedActivity,
  (id) => {
    if (id == null) return
    const index = props.filteredActivities.findIndex((activity) => activity.id === id)
    if (index >= 0) virtualizer.value.scrollToIndex(index, { align: 'auto' })
  },
)
</script>

<style scoped>
.activity-list {
  height: 100%;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

/* ---------------- Header ---------------- */
.list-header {
  padding: var(--space-4) var(--space-4) var(--space-3);
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  border-bottom: 1px solid var(--color-border);
}

.list-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}

.list-title-row h2 {
  font-size: var(--font-size-xl);
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--color-text);
}

.count-badge {
  font-size: var(--font-size-xs);
  font-weight: 600;
  color: var(--color-text-muted);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  padding: 2px var(--space-2);
  border-radius: var(--radius-full);
  font-variant-numeric: tabular-nums;
}

.summary-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--space-2);
}

.summary-tile {
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
}

.summary-tile:first-child {
  background: var(--gradient-brand);
  border-color: transparent;
  color: #fff;
}

.summary-tile dt {
  font-size: 0.6875rem;
  font-weight: 500;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--color-text-muted);
}

.summary-tile:first-child dt {
  color: rgba(255, 255, 255, 0.85);
}

.summary-tile dd {
  font-size: var(--font-size-xl);
  font-weight: 700;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
  line-height: 1.3;
  white-space: nowrap;
}

.summary-tile dd small {
  font-size: var(--font-size-xs);
  font-weight: 600;
  margin-left: 2px;
  opacity: 0.75;
}

/* ---------------- Search ---------------- */
.search-field {
  position: relative;
  display: flex;
  align-items: center;
}

.search-icon {
  position: absolute;
  left: var(--space-3);
  color: var(--color-text-muted);
  pointer-events: none;
}

.activity-search {
  width: 100%;
  height: 38px;
  padding: 0 36px 0 36px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-full);
  font: inherit;
  font-size: var(--font-size-sm);
  background: var(--color-surface-2);
  color: var(--color-text);
  transition:
    border-color var(--duration-fast) var(--ease-out),
    box-shadow var(--duration-fast) var(--ease-out);
}

.activity-search::-webkit-search-cancel-button {
  display: none;
}

.activity-search::placeholder {
  color: var(--color-text-muted);
}

.activity-search:hover {
  border-color: var(--color-border-strong);
}

.activity-search:focus {
  outline: none;
  border-color: var(--color-brand);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-brand) 22%, transparent);
}

.search-clear {
  position: absolute;
  right: 6px;
  width: 26px;
  height: 26px;
  border-radius: var(--radius-full);
  border: none;
  background: var(--color-surface);
  color: var(--color-text-muted);
  font-size: var(--font-size-lg);
  line-height: 1;
  cursor: pointer;
}

.search-clear:hover {
  color: var(--color-text);
}

/* ---------------- Type chips ---------------- */
.type-chips {
  display: flex;
  gap: var(--space-2);
  overflow-x: auto;
  margin: 0 calc(var(--space-4) * -1);
  padding: 2px var(--space-4);
  scrollbar-width: none;
  mask-image: linear-gradient(90deg, transparent 0, #000 12px, #000 calc(100% - 24px), transparent);
  -webkit-mask-image: linear-gradient(
    90deg,
    transparent 0,
    #000 12px,
    #000 calc(100% - 24px),
    transparent
  );
}

.type-chips::-webkit-scrollbar {
  display: none;
}

.chip {
  --chip-color: var(--color-text);
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
  height: 30px;
  padding: 0 var(--space-3);
  border-radius: var(--radius-full);
  border: 1px solid var(--color-border);
  background: var(--color-surface-2);
  color: var(--color-text);
  font: inherit;
  font-size: var(--font-size-xs);
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition:
    background-color var(--duration-fast) var(--ease-out),
    border-color var(--duration-fast) var(--ease-out),
    color var(--duration-fast) var(--ease-out);
}

.chip :deep(.activity-icon) {
  color: var(--chip-color);
}

.chip:hover {
  border-color: var(--color-border-strong);
}

.chip.active {
  background: var(--chip-color);
  border-color: var(--chip-color);
  color: #fff;
}

.chip:first-child.active {
  background: var(--color-text);
  border-color: var(--color-text);
  color: var(--color-bg);
}

.chip.active :deep(.activity-icon) {
  color: #fff;
}

.chip-count {
  font-variant-numeric: tabular-nums;
  opacity: 0.6;
  font-weight: 500;
}

/* ---------------- Cards ---------------- */
.activity-items {
  list-style: none;
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: var(--space-2);
  display: flex;
  flex-direction: column;
  gap: 2px;
  overscroll-behavior: contain;
}

.activity-items.virtual {
  display: block;
  padding: 0 var(--space-2);
}

.virtual-list {
  position: relative;
  width: 100%;
  list-style: none;
}

.virtual-row {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
}

.activity-card {
  --activity-color: var(--color-brand);
  position: relative;
  display: flex;
  gap: var(--space-3);
  padding: var(--space-3);
  border-radius: var(--radius-md);
  cursor: pointer;
  border: 1px solid transparent;
  transition:
    background-color var(--duration-fast) var(--ease-out),
    border-color var(--duration-fast) var(--ease-out),
    box-shadow var(--duration-fast) var(--ease-out);
}

.activity-card:hover {
  background: color-mix(in srgb, var(--color-surface) 70%, transparent);
}

.activity-card.selected {
  background: var(--color-surface-2);
  border-color: color-mix(in srgb, var(--activity-color) 45%, transparent);
  box-shadow:
    var(--shadow-md),
    inset 3px 0 0 var(--activity-color);
}

.card-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 40px;
  height: 40px;
  border-radius: var(--radius-md);
  color: var(--activity-color);
  background: color-mix(in srgb, var(--activity-color) 13%, transparent);
}

.activity-card.selected .card-icon {
  background: var(--activity-color);
  color: #fff;
}

.card-body {
  flex: 1;
  min-width: 0;
}

.card-top {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

.activity-name {
  flex: 1;
  min-width: 0;
  font-size: var(--font-size-sm);
  font-weight: 600;
  color: var(--color-text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.strava-link {
  color: var(--color-text-muted);
  display: inline-flex;
  padding: 4px;
  border-radius: var(--radius-xs);
  flex-shrink: 0;
  opacity: 0;
  transition:
    opacity var(--duration-fast) var(--ease-out),
    color var(--duration-fast) var(--ease-out);
}

.activity-card:hover .strava-link,
.activity-card.selected .strava-link,
.strava-link:focus-visible {
  opacity: 1;
}

.strava-link:hover {
  color: var(--color-brand);
}

@media (hover: none) {
  .strava-link {
    opacity: 1;
  }
}

.card-meta {
  display: flex;
  gap: 6px;
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
  margin-top: 1px;
  white-space: nowrap;
  overflow: hidden;
}

.card-type {
  color: var(--activity-color);
  font-weight: 600;
}

.card-stats {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1) var(--space-4);
  margin-top: var(--space-2);
}

.card-stat dt {
  font-size: 0.625rem;
  font-weight: 500;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--color-text-muted);
}

.card-stat dd {
  font-size: var(--font-size-sm);
  font-weight: 600;
  color: var(--color-text);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

/* ---------------- Skeleton ---------------- */
.skeleton-card {
  display: flex;
  gap: var(--space-3);
  padding: var(--space-3);
}

.skeleton-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding-top: 2px;
}

.skeleton {
  display: block;
  border-radius: var(--radius-sm);
  background: linear-gradient(
    90deg,
    var(--color-surface) 0%,
    var(--color-border) 50%,
    var(--color-surface) 100%
  );
  background-size: 200% 100%;
  animation: shimmer 1.4s ease-in-out infinite;
}

.skeleton-icon {
  width: 40px;
  height: 40px;
  border-radius: var(--radius-md);
  flex-shrink: 0;
}

.skeleton-line {
  height: 10px;
}

@keyframes shimmer {
  from {
    background-position: 200% 0;
  }
  to {
    background-position: -200% 0;
  }
}

/* ---------------- Empty states ---------------- */
.empty-state {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  padding: var(--space-6) var(--space-5);
  text-align: center;
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}

.empty-state h3 {
  color: var(--color-text);
  font-size: var(--font-size-md);
  font-weight: 600;
}

.empty-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 56px;
  height: 56px;
  border-radius: var(--radius-full);
  background: var(--color-surface);
  color: var(--color-text-muted);
  margin-bottom: var(--space-2);
}

.reset-button {
  margin-top: var(--space-2);
  height: 32px;
  padding: 0 var(--space-4);
  border-radius: var(--radius-full);
  border: 1px solid var(--color-border);
  background: var(--color-surface-2);
  color: var(--color-text);
  font: inherit;
  font-size: var(--font-size-sm);
  font-weight: 600;
  cursor: pointer;
}

.reset-button:hover {
  border-color: var(--color-border-strong);
}

@media (max-width: 768px) {
  .list-header {
    padding-top: var(--space-1);
  }
}
</style>

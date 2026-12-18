<template>
  <div class="map-container">
    <div id="activity-map" ref="mapContainer" class="activity-map"></div>

    <div class="map-controls" role="toolbar" aria-label="Map controls">
      <button
        type="button"
        class="map-control"
        title="Fit all activities"
        aria-label="Fit all activities"
        :disabled="activities.length === 0"
        @click="fitAll"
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
          <path d="M4 8v-2a2 2 0 0 1 2 -2h2" />
          <path d="M4 16v2a2 2 0 0 0 2 2h2" />
          <path d="M16 4h2a2 2 0 0 1 2 2v2" />
          <path d="M16 20h2a2 2 0 0 0 2 -2v-2" />
        </svg>
      </button>
      <button
        type="button"
        class="map-control"
        :class="{ active: mapStore.showMarkers }"
        :aria-pressed="mapStore.showMarkers"
        :title="mapStore.showMarkers ? 'Hide start markers' : 'Show start markers'"
        aria-label="Show start markers"
        @click="mapStore.toggleMarkers()"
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
          <path d="M9 11a3 3 0 1 0 6 0a3 3 0 0 0 -6 0" />
          <path
            d="M17.657 16.657l-4.243 4.243a2 2 0 0 1 -2.827 0l-4.244 -4.243a8 8 0 1 1 11.314 0z"
          />
        </svg>
      </button>
    </div>

    <Transition name="fade">
      <div v-if="loading" class="map-loading">
        <div class="map-loading-card">
          <div class="spinner"></div>
          <p>Loading your activities…</p>
        </div>
      </div>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch } from 'vue'
import type { Ref } from 'vue'
import L from 'leaflet'
import type { StravaActivity } from '@/services/strava'
import { decodePolyline } from '@/utils/polyline'
import { useMapStore } from '@/stores/map'
import { formatDate } from '@/utils/date'
import {
  escapeHtml,
  formatDistance,
  formatDuration,
  formatElevation,
  formatSpeedOrPace,
} from '@/utils/format'
import { getActivityColor, getActivityIconSvgMarkup } from '@/utils/activityStyle'
import { useMediaQuery } from '@/composables/useMediaQuery'

// Import Leaflet CSS
import 'leaflet/dist/leaflet.css'

const mapStore = useMapStore()

// Fix Leaflet default markers in Vite/Webpack
// eslint-disable-next-line @typescript-eslint/no-explicit-any
delete (L.Icon.Default.prototype as any)._getIconUrl
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
})

/**
 * Esri Canvas basemaps — muted, low-noise tiles (light + dark) that
 * make the colored routes pop. No API key required. Labels come from
 * a separate reference layer drawn on top of the base.
 */
const ESRI_CANVAS = 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas'
const TILE_URLS = {
  light: {
    base: `${ESRI_CANVAS}/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}`,
    labels: `${ESRI_CANVAS}/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}`,
  },
  dark: {
    base: `${ESRI_CANVAS}/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}`,
    labels: `${ESRI_CANVAS}/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}`,
  },
} as const
const TILE_ATTRIBUTION =
  'Tiles &copy; <a href="https://www.esri.com">Esri</a> &mdash; Esri, HERE, Garmin, &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
const TILE_MAX_ZOOM = 16

const ROUTE_STYLE = { weight: 3, opacity: 0.8 }
const ROUTE_DIMMED = { weight: 2.5, opacity: 0.3 }
const ROUTE_HOVER = { weight: 5, opacity: 1 }
const ROUTE_SELECTED = { weight: 5, opacity: 1 }
/** Douglas-Peucker tolerance in screen px: fewer vertices when zoomed out. */
const ROUTE_SMOOTH_FACTOR = 1.5

interface Props {
  activities: StravaActivity[]
  loading?: boolean
  selectedActivity?: number | null
  /** Pixels covered by floating UI on the left; used when framing routes. */
  insetLeft?: number
}

const props = withDefaults(defineProps<Props>(), {
  loading: false,
  selectedActivity: null,
  insetLeft: 0,
})

const emit = defineEmits<{
  activitySelected: [activity: StravaActivity]
  selectionCleared: []
}>()

const prefersDark = useMediaQuery('(prefers-color-scheme: dark)')

/**
 * Layers built for one activity. Entries are created the first time an
 * activity is shown and reused across filter changes, so each route is
 * decoded and built once (rebuilt only if its route, type or start point
 * changes).
 */
interface RouteEntry {
  /** Latest activity object for this id; read by handlers and popups. */
  activity: StravaActivity
  signature: string
  polyline: L.Polyline | null
  marker: L.Marker | null
}

const mapContainer: Ref<HTMLElement | null> = ref(null)
let map: L.Map | null = null
let tileLayer: L.TileLayer | null = null
let labelLayer: L.TileLayer | null = null
let activityLayers: L.LayerGroup | null = null
let markerLayer: L.LayerGroup | null = null
let selectionLayer: L.LayerGroup | null = null
const routesById = new Map<number, RouteEntry>()
/** Ids of the activities currently on the map. */
let visibleIds = new Set<number>()
let allBounds: L.LatLngBounds | null = null

const fitPadding = () => ({
  paddingTopLeft: L.point(props.insetLeft + 32, 32),
  paddingBottomRight: L.point(32, 32),
})

const initializeMap = () => {
  if (!mapContainer.value) return

  map = L.map(mapContainer.value, {
    center: [40.7128, -74.006], // Default to NYC
    zoom: 10,
    zoomControl: false,
    minZoom: 3,
    maxBounds: L.latLngBounds(L.latLng(-90, -180), L.latLng(90, 180)),
    // One <canvas> for all routes instead of one SVG <path> each. A small
    // hit tolerance keeps thin routes easy to hover and tap.
    preferCanvas: true,
    renderer: L.canvas({ tolerance: 3 }),
  })

  L.control.zoom({ position: 'bottomright' }).addTo(map)

  const tiles = prefersDark.value ? TILE_URLS.dark : TILE_URLS.light
  tileLayer = L.tileLayer(tiles.base, {
    attribution: TILE_ATTRIBUTION,
    maxNativeZoom: TILE_MAX_ZOOM,
    maxZoom: 19,
  }).addTo(map)

  // Labels sit in their own pane above the routes so place names stay
  // readable even under dense route clusters.
  map.createPane('labels')
  const labelsPane = map.getPane('labels')
  if (labelsPane) {
    labelsPane.style.zIndex = '450'
    labelsPane.style.pointerEvents = 'none'
  }
  labelLayer = L.tileLayer(tiles.labels, {
    pane: 'labels',
    maxNativeZoom: TILE_MAX_ZOOM,
    maxZoom: 19,
  }).addTo(map)

  activityLayers = L.layerGroup().addTo(map)
  selectionLayer = L.layerGroup().addTo(map)
  markerLayer = L.layerGroup()
  if (mapStore.showMarkers) markerLayer.addTo(map)

  // Clicking empty map clears the current selection.
  map.on('click', () => {
    if (props.selectedActivity != null) emit('selectionCleared')
  })
}

const activityPopup = (activity: StravaActivity) => {
  const color = getActivityColor(activity.type)
  const speed = formatSpeedOrPace(activity.average_speed, activity.type)
  const type = escapeHtml(activity.type.replace(/([a-z])([A-Z])/g, '$1 $2'))
  const elevation =
    activity.total_elevation_gain > 0
      ? `<div><dt>Elev.</dt><dd>${formatElevation(activity.total_elevation_gain)}</dd></div>`
      : ''
  return `
      <div class="activity-popup" style="--activity-color: ${color}">
        <div class="popup-head">
          <span class="popup-icon">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${getActivityIconSvgMarkup(activity.type)}</svg>
          </span>
          <div class="popup-title">
            <h3>${escapeHtml(activity.name)}</h3>
            <p><span class="popup-type">${type}</span> · ${formatDate(activity.start_date)}</p>
          </div>
        </div>
        <dl class="popup-stats">
          <div><dt>Distance</dt><dd>${formatDistance(activity.distance, 2)}</dd></div>
          <div><dt>Time</dt><dd>${formatDuration(activity.moving_time)}</dd></div>
          <div><dt>${speed.label}</dt><dd>${speed.value}</dd></div>
          ${elevation}
        </dl>
        <a class="popup-link" href="https://www.strava.com/activities/${activity.id}" target="_blank" rel="noopener noreferrer">
          View on Strava
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 7l-10 10" /><path d="M8 7l9 0l0 9" /></svg>
        </a>
      </div>
    `
}

const popupOptions: L.PopupOptions = {
  className: 'activity-popup-wrapper',
  maxWidth: 300,
  minWidth: 270,
  autoPanPaddingTopLeft: L.point(24, 24),
}

const baseStyleFor = (activityId: number) => {
  if (props.selectedActivity == null) return ROUTE_STYLE
  return activityId === props.selectedActivity ? ROUTE_SELECTED : ROUTE_DIMMED
}

const routeSignature = (activity: StravaActivity) =>
  `${activity.type}|${activity.map?.summary_polyline ?? ''}|${activity.start_latlng?.join(',') ?? ''}`

const createPolyline = (entry: RouteEntry): L.Polyline | null => {
  const { activity } = entry
  if (!activity.map?.summary_polyline) return null
  try {
    // Decoded once per activity: the entry (and this polyline) is reused
    // until the encoded route changes.
    const coordinates = decodePolyline(activity.map.summary_polyline)
    if (coordinates.length === 0) return null
    const polyline = L.polyline(coordinates, {
      color: getActivityColor(activity.type),
      lineCap: 'round',
      lineJoin: 'round',
      smoothFactor: ROUTE_SMOOTH_FACTOR,
      ...baseStyleFor(activity.id),
    })
    // Lazy content: the popup HTML is only built when the popup opens.
    polyline.bindPopup(() => activityPopup(entry.activity), popupOptions)
    polyline.on('click', (event) => {
      L.DomEvent.stopPropagation(event)
      emit('activitySelected', entry.activity)
    })
    polyline.on('mouseover', () => {
      if (entry.activity.id !== props.selectedActivity) polyline.setStyle(ROUTE_HOVER)
    })
    polyline.on('mouseout', () => {
      polyline.setStyle(baseStyleFor(entry.activity.id))
    })
    return polyline
  } catch (error) {
    console.warn('Error decoding polyline for activity:', activity.id, error)
    return null
  }
}

const createMarker = (entry: RouteEntry): L.Marker | null => {
  const { activity } = entry
  if (!activity.start_latlng || activity.start_latlng.length !== 2) return null
  const [lat, lng] = activity.start_latlng
  const marker = L.marker([lat, lng], {
    icon: L.divIcon({
      className: 'activity-start-marker',
      html: `<div class="marker-content" style="background-color: ${getActivityColor(activity.type)}">
                <svg class="marker-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${getActivityIconSvgMarkup(activity.type)}</svg>
              </div>`,
      iconSize: [26, 26],
      iconAnchor: [13, 13],
    }),
  })
  marker.bindPopup(() => activityPopup(entry.activity), popupOptions)
  marker.on('click', (event) => {
    L.DomEvent.stopPropagation(event)
    emit('activitySelected', entry.activity)
  })
  return marker
}

/** Take an entry's layers off the map. */
const hideEntry = (entry: RouteEntry) => {
  if (entry.polyline) activityLayers?.removeLayer(entry.polyline)
  if (entry.marker) markerLayer?.removeLayer(entry.marker)
}

/**
 * Return the cached entry for an activity, building it on first use or
 * when its route/type/start changed. `fresh` entries are not on the map.
 */
const getEntry = (activity: StravaActivity): { entry: RouteEntry; fresh: boolean } => {
  const cached = routesById.get(activity.id)
  if (cached) {
    if (cached.activity === activity) return { entry: cached, fresh: false }
    const signature = routeSignature(activity)
    if (signature === cached.signature) {
      cached.activity = activity
      return { entry: cached, fresh: false }
    }
    if (visibleIds.has(activity.id)) hideEntry(cached)
  }
  const entry: RouteEntry = {
    activity,
    signature: routeSignature(activity),
    polyline: null,
    marker: null,
  }
  entry.polyline = createPolyline(entry)
  entry.marker = createMarker(entry)
  routesById.set(activity.id, entry)
  return { entry, fresh: true }
}

const computeBounds = () => {
  const bounds = L.latLngBounds([])
  visibleIds.forEach((id) => {
    const entry = routesById.get(id)
    if (!entry) return
    if (entry.polyline) bounds.extend(entry.polyline.getBounds())
    if (mapStore.showMarkers && entry.marker) bounds.extend(entry.marker.getLatLng())
  })
  allBounds = bounds.isValid() ? bounds : null
}

/**
 * Sync the map with `props.activities`. Only routes that appeared or
 * disappeared are added or removed; layers already on the map stay.
 */
const syncActivities = (moveBounds = true) => {
  if (!map || !activityLayers || !markerLayer) return

  const nextIds = new Set<number>()
  for (const activity of props.activities) {
    try {
      const { entry, fresh } = getEntry(activity)
      nextIds.add(activity.id)
      if (fresh || !visibleIds.has(activity.id)) {
        if (entry.polyline) {
          entry.polyline.setStyle(baseStyleFor(activity.id))
          activityLayers.addLayer(entry.polyline)
        }
        if (entry.marker) markerLayer.addLayer(entry.marker)
      }
    } catch (error) {
      console.error('Error processing activity:', activity.id, error)
    }
  }

  visibleIds.forEach((id) => {
    if (nextIds.has(id)) return
    const entry = routesById.get(id)
    if (entry) hideEntry(entry)
  })
  visibleIds = nextIds

  computeBounds()
  if (moveBounds && allBounds) map.fitBounds(allBounds, fitPadding())

  applySelectionStyles()
}

const fitAll = () => {
  if (map && allBounds?.isValid()) {
    map.flyToBounds(allBounds, { ...fitPadding(), duration: 0.8 })
  }
}

/**
 * Restyle every visible route for the current selection: selected route
 * on top with a light casing, everything else dimmed. The canvas renderer
 * draws in layer order, so the casing is added last and the selected
 * route is then brought in front of it. Reordering (instead of moving the
 * route to another group) keeps an open popup on that route open.
 */
const applySelectionStyles = () => {
  selectionLayer?.clearLayers()

  visibleIds.forEach((id) => routesById.get(id)?.polyline?.setStyle(baseStyleFor(id)))

  const selectedId = props.selectedActivity
  const selected =
    selectedId != null && visibleIds.has(selectedId)
      ? routesById.get(selectedId)?.polyline
      : undefined
  if (selected && selectionLayer) {
    const casing = L.polyline(selected.getLatLngs() as L.LatLng[], {
      color: prefersDark.value ? '#0b0d10' : '#ffffff',
      weight: 10,
      opacity: 0.9,
      lineCap: 'round',
      lineJoin: 'round',
      smoothFactor: ROUTE_SMOOTH_FACTOR,
      interactive: false,
    })
    selectionLayer.addLayer(casing)
    // Draw the selected route above the casing.
    selected.bringToFront()
  }
}

const highlightActivity = (activityId: number | null) => {
  if (!map || !activityLayers) return

  applySelectionStyles()

  if (activityId == null) return
  const activity = props.activities.find((a) => a.id === activityId)
  if (!activity) return

  const polyline = visibleIds.has(activityId) ? routesById.get(activityId)?.polyline : undefined
  if (polyline) {
    map.flyToBounds(polyline.getBounds(), { ...fitPadding(), maxZoom: 16, duration: 0.8 })
    return
  }

  // Fallback: zoom to start/end latlng
  const point = activity.start_latlng ?? activity.end_latlng
  if (point && point.length === 2) {
    map.flyTo(point as [number, number], 15, { duration: 0.8 })
  }
}

// The activities array is replaced (never mutated) on data and filter
// changes, so a shallow watcher is enough.
watch(
  () => props.activities,
  () => {
    syncActivities()
  },
)

watch(
  () => props.selectedActivity,
  (newActivityId) => {
    highlightActivity(newActivityId)
  },
)

// Markers live in their own group: toggling only adds/removes the group.
watch(
  () => mapStore.showMarkers,
  (show) => {
    if (!map || !markerLayer) return
    if (show) map.addLayer(markerLayer)
    else map.removeLayer(markerLayer)
    computeBounds()
  },
)

watch(prefersDark, (dark) => {
  const tiles = dark ? TILE_URLS.dark : TILE_URLS.light
  tileLayer?.setUrl(tiles.base)
  labelLayer?.setUrl(tiles.labels)
  applySelectionStyles()
})

onMounted(() => {
  initializeMap()
  if (props.activities.length > 0) {
    syncActivities()
  }
})

onUnmounted(() => {
  if (map) {
    map.remove()
    map = null
  }
  routesById.clear()
  visibleIds = new Set()
})
</script>

<style scoped>
.map-container {
  position: relative;
  height: 100%;
  width: 100%;
}

.activity-map {
  height: 100%;
  width: 100%;
  z-index: 1;
  background: var(--color-surface);
}

/* ---------------- Floating controls ---------------- */
.map-controls {
  position: absolute;
  top: var(--panel-gap);
  right: var(--panel-gap);
  z-index: var(--z-control);
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 4px;
  background: var(--glass-bg-strong);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid var(--glass-border);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-float);
}

.map-control {
  width: 36px;
  height: 36px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-text);
  cursor: pointer;
  transition:
    background-color var(--duration-fast) var(--ease-out),
    color var(--duration-fast) var(--ease-out);
}

.map-control:hover:not(:disabled) {
  background: var(--color-surface);
}

.map-control.active {
  background: var(--color-brand);
  color: #fff;
}

.map-control:disabled {
  opacity: 0.4;
  cursor: default;
}

/* ---------------- Loading ---------------- */
.map-loading {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: color-mix(in srgb, var(--color-bg) 55%, transparent);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
  z-index: var(--z-loading);
}

.map-loading-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-5) var(--space-6);
  background: var(--glass-bg-strong);
  border: 1px solid var(--glass-border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-float);
  color: var(--color-text);
  font-weight: 500;
}

.spinner {
  width: 32px;
  height: 32px;
  border: 3px solid var(--color-border);
  border-top-color: var(--color-brand);
  border-radius: var(--radius-full);
  animation: spin 0.9s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity var(--duration-base) var(--ease-out);
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

/* ---------------- Leaflet chrome ---------------- */
:deep(.leaflet-container) {
  font-family: var(--font-sans);
}

:deep(.leaflet-bar) {
  border: 1px solid var(--glass-border) !important;
  border-radius: var(--radius-md) !important;
  box-shadow: var(--shadow-float) !important;
  overflow: hidden;
}

:deep(.leaflet-bar a) {
  width: 36px !important;
  height: 36px !important;
  line-height: 36px !important;
  background: var(--glass-bg-strong);
  color: var(--color-text);
  border-bottom-color: var(--color-border) !important;
}

:deep(.leaflet-bar a:hover) {
  background: var(--color-surface);
}

:deep(.leaflet-bottom.leaflet-right) {
  margin: 0 calc(var(--panel-gap) - 10px) calc(var(--panel-gap) - 10px) 0;
}

:deep(.leaflet-control-attribution) {
  background: var(--glass-bg) !important;
  color: var(--color-text-muted);
  border-radius: var(--radius-sm) 0 0 0;
  font-size: 10px;
}

:deep(.leaflet-control-attribution a) {
  color: inherit;
}

:deep(.activity-start-marker) {
  background: transparent;
  border: none;
}

:deep(.marker-content) {
  width: 26px;
  height: 26px;
  border-radius: var(--radius-full);
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  border: 2px solid #fff;
  box-shadow: var(--shadow-md);
  transition: transform var(--duration-fast) var(--ease-out);
}

:deep(.marker-content:hover) {
  transform: scale(1.15);
}

:deep(.marker-content .marker-icon) {
  width: 14px;
  height: 14px;
}

/* ---------------- Popup ---------------- */
:deep(.activity-popup-wrapper .leaflet-popup-content-wrapper) {
  background: var(--color-surface-2);
  color: var(--color-text);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-float);
  border: 1px solid var(--color-border);
  padding: 0;
}

:deep(.activity-popup-wrapper .leaflet-popup-content) {
  margin: 0;
}

:deep(.activity-popup-wrapper .leaflet-popup-tip) {
  background: var(--color-surface-2);
  box-shadow: none;
}

:deep(.activity-popup-wrapper a.leaflet-popup-close-button) {
  top: 8px;
  right: 8px;
  color: var(--color-text-muted);
}

:deep(.activity-popup) {
  padding: var(--space-4);
  font-family: var(--font-sans);
}

:deep(.popup-head) {
  display: flex;
  gap: var(--space-3);
  align-items: center;
  padding-right: var(--space-4);
}

:deep(.popup-icon) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 36px;
  height: 36px;
  border-radius: var(--radius-md);
  color: #fff;
  background: var(--activity-color);
}

:deep(.popup-title) {
  min-width: 0;
}

:deep(.popup-title h3) {
  margin: 0;
  font-size: var(--font-size-md);
  font-weight: 700;
  line-height: 1.25;
  letter-spacing: -0.01em;
  color: var(--color-text);
}

:deep(.popup-title p) {
  margin: 2px 0 0;
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
}

:deep(.popup-type) {
  color: var(--activity-color);
  font-weight: 600;
}

:deep(.popup-stats) {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: var(--space-2);
  margin: var(--space-3) 0;
}

:deep(.popup-stats > div) {
  padding: var(--space-2) var(--space-3);
  background: var(--color-surface);
  border-radius: var(--radius-sm);
}

:deep(.popup-stats dt) {
  font-size: 0.625rem;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--color-text-muted);
}

:deep(.popup-stats dd) {
  margin: 0;
  white-space: nowrap;
  font-size: var(--font-size-sm);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

:deep(.popup-link) {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  color: var(--color-brand) !important;
  font-size: var(--font-size-sm);
  font-weight: 600;
  text-decoration: none;
}

:deep(.popup-link:hover) {
  text-decoration: underline;
}

@media (max-width: 768px) {
  .map-controls {
    top: var(--space-3);
    right: var(--space-3);
  }

  :deep(.leaflet-bottom.leaflet-right) {
    margin-bottom: 72px;
  }
}
</style>

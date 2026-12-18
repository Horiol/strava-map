/**
 * Display formatters shared by the activity list, map popups and the
 * summary tiles. Keep presentation logic here so every surface shows
 * the same units and rounding.
 */

const numberFormatter = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 })

const PACE_TYPES = new Set(['Run', 'TrailRun', 'VirtualRun', 'Walk', 'Hike'])

export function formatNumber(value: number): string {
  return numberFormatter.format(value)
}

/** Meters → "12.3 km" (or "850 m" for short distances). */
export function formatDistance(meters: number, decimals = 1): string {
  if (meters < 1000) return `${Math.round(meters)} m`
  return `${(meters / 1000).toFixed(decimals)} km`
}

/** Seconds → "1h 23m" / "45m". */
export function formatDuration(seconds: number): string {
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  if (hours > 0) return `${hours}h ${minutes.toString().padStart(2, '0')}m`
  return `${minutes}m`
}

/** Seconds → hours as a bare number ("4.5", "123") for aggregated totals. */
export function formatHours(seconds: number): string {
  const hours = seconds / 3600
  if (hours < 10) return hours.toFixed(1)
  return formatNumber(Math.round(hours))
}

export function formatElevation(meters: number): string {
  return `${formatNumber(Math.round(meters))} m`
}

/**
 * Speed for rides, pace (min/km) for foot-based activities — this is
 * how athletes actually read these numbers.
 */
export function formatSpeedOrPace(
  metersPerSecond: number,
  type: string | null | undefined,
): { label: string; value: string } {
  if (type && PACE_TYPES.has(type) && metersPerSecond > 0) {
    const secondsPerKm = 1000 / metersPerSecond
    const minutes = Math.floor(secondsPerKm / 60)
    const seconds = Math.round(secondsPerKm % 60)
    const normalized =
      seconds === 60 ? `${minutes + 1}:00` : `${minutes}:${seconds.toString().padStart(2, '0')}`
    return { label: 'Pace', value: `${normalized} /km` }
  }
  return { label: 'Speed', value: `${(metersPerSecond * 3.6).toFixed(1)} km/h` }
}

const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}

/** Escape user-provided strings before interpolating into HTML (Leaflet popups). */
export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => HTML_ESCAPES[char] ?? char)
}

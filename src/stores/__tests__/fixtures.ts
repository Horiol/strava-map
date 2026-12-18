import type { StravaActivity } from '@/services/strava'

let nextId = 1

export function activity(over: Partial<StravaActivity> = {}): StravaActivity {
  const id = over.id ?? nextId++
  return {
    id,
    name: `Activity ${id}`,
    distance: 1000,
    moving_time: 600,
    elapsed_time: 600,
    total_elevation_gain: 0,
    type: 'Run',
    start_date: new Date(Date.UTC(2024, 0, 1) + id * 60_000).toISOString(),
    start_date_local: '',
    timezone: '',
    utc_offset: 0,
    start_latlng: [41.39, 2.16],
    end_latlng: [41.39, 2.16],
    map: { id: `m${id}`, summary_polyline: '', resource_state: 2 },
    average_speed: 3,
    max_speed: 4,
    kudos_count: 0,
    comment_count: 0,
    athlete_count: 1,
    photo_count: 0,
    achievement_count: 0,
    ...over,
  }
}

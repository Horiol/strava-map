import { describe, expect, it } from 'vitest'

import {
  escapeHtml,
  formatDistance,
  formatDuration,
  formatElevation,
  formatHours,
  formatNumber,
  formatSpeedOrPace,
} from '../format'

describe('formatDistance', () => {
  it('uses metres below 1 km, rounded', () => {
    expect(formatDistance(0)).toBe('0 m')
    expect(formatDistance(849.6)).toBe('850 m')
    expect(formatDistance(999.4)).toBe('999 m')
  })

  it('uses km from 1 km, with configurable decimals', () => {
    expect(formatDistance(1000)).toBe('1.0 km')
    expect(formatDistance(12345)).toBe('12.3 km')
    expect(formatDistance(12345, 2)).toBe('12.35 km')
    expect(formatDistance(42195, 0)).toBe('42 km')
  })
})

describe('formatDuration', () => {
  it('shows minutes only under an hour', () => {
    expect(formatDuration(0)).toBe('0m')
    expect(formatDuration(59)).toBe('0m')
    expect(formatDuration(45 * 60 + 30)).toBe('45m')
  })

  it('shows hours and zero-padded minutes from an hour', () => {
    expect(formatDuration(3600)).toBe('1h 00m')
    expect(formatDuration(3600 + 5 * 60)).toBe('1h 05m')
    expect(formatDuration(26 * 3600 + 23 * 60)).toBe('26h 23m')
  })
})

describe('formatHours', () => {
  it('uses one decimal below 10 hours', () => {
    expect(formatHours(0)).toBe('0.0')
    expect(formatHours(4.5 * 3600)).toBe('4.5')
    expect(formatHours(9.94 * 3600)).toBe('9.9')
  })

  it('rounds to whole hours from 10 hours', () => {
    expect(formatHours(10 * 3600)).toBe(formatNumber(10))
    expect(formatHours(123.4 * 3600)).toBe(formatNumber(123))
    expect(formatHours(1234.6 * 3600)).toBe(formatNumber(1235))
  })
})

describe('formatElevation', () => {
  it('rounds to whole metres', () => {
    expect(formatElevation(0)).toBe('0 m')
    expect(formatElevation(850.4)).toBe('850 m')
    expect(formatElevation(850.5)).toBe('851 m')
  })

  it('uses the locale number formatter for large values', () => {
    expect(formatElevation(12345.6)).toBe(`${formatNumber(12346)} m`)
  })
})

describe('formatSpeedOrPace', () => {
  /** Convert a pace in seconds per km to metres per second. */
  const pace = (secondsPerKm: number) => 1000 / secondsPerKm

  it('shows pace (min/km) for foot-based activities', () => {
    for (const type of ['Run', 'TrailRun', 'VirtualRun', 'Walk', 'Hike']) {
      expect(formatSpeedOrPace(pace(5 * 60 + 30), type)).toEqual({
        label: 'Pace',
        value: '5:30 /km',
      })
    }
  })

  it('zero-pads seconds', () => {
    expect(formatSpeedOrPace(pace(4 * 60 + 5), 'Run').value).toBe('4:05 /km')
  })

  it('rolls 59.5+ seconds over to the next minute instead of showing ":60"', () => {
    // 5:59.6 /km → seconds rounds to 60 → must display 6:00.
    expect(formatSpeedOrPace(pace(5 * 60 + 59.6), 'Run').value).toBe('6:00 /km')
    // 5:59.4 /km → stays 5:59.
    expect(formatSpeedOrPace(pace(5 * 60 + 59.4), 'Run').value).toBe('5:59 /km')
  })

  it('handles exact minutes despite floating-point error', () => {
    // 1000 / (1000 / 300) can come out as 299.999…, which floors to 4
    // minutes and rounds to 60 seconds.
    expect(formatSpeedOrPace(pace(300), 'Run').value).toBe('5:00 /km')
    expect(formatSpeedOrPace(pace(420), 'Walk').value).toBe('7:00 /km')
  })

  it('shows speed (km/h) for rides and other activities', () => {
    expect(formatSpeedOrPace(10, 'Ride')).toEqual({ label: 'Speed', value: '36.0 km/h' })
    expect(formatSpeedOrPace(8.3333, 'Swim')).toEqual({ label: 'Speed', value: '30.0 km/h' })
  })

  it('falls back to speed when type is missing', () => {
    expect(formatSpeedOrPace(5, undefined).label).toBe('Speed')
    expect(formatSpeedOrPace(5, null).label).toBe('Speed')
  })

  it('falls back to speed for zero speed on pace types (avoids Infinity)', () => {
    expect(formatSpeedOrPace(0, 'Run')).toEqual({ label: 'Speed', value: '0.0 km/h' })
  })
})

describe('escapeHtml', () => {
  it('escapes the five HTML-significant characters', () => {
    expect(escapeHtml(`<a href="x" title='y'>Tom & Jerry</a>`)).toBe(
      '&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;Tom &amp; Jerry&lt;/a&gt;',
    )
  })

  it('leaves safe strings untouched', () => {
    expect(escapeHtml('Morning Run ☀️ — 10k')).toBe('Morning Run ☀️ — 10k')
    expect(escapeHtml('')).toBe('')
  })

  it('does not double-escape in a single pass', () => {
    expect(escapeHtml('&amp;')).toBe('&amp;amp;')
  })
})

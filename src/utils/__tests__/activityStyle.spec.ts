import { describe, expect, it } from 'vitest'

import {
  ACTIVITY_COLORS,
  applyActivityColorsToRoot,
  getActivityColor,
  getActivityIconPaths,
  getActivityIconSvgMarkup,
  getActivityShortLabel,
} from '../activityStyle'

const BRAND_ORANGE = '#fc4c02'

describe('getActivityColor', () => {
  it('returns the mapped colour for known types', () => {
    expect(getActivityColor('Ride')).toBe(BRAND_ORANGE)
    expect(getActivityColor('Run')).toBe('#a518a3')
    expect(getActivityColor('Swim')).toBe('#0077be')
  })

  it('falls back to brand orange for missing or unknown types', () => {
    expect(getActivityColor(undefined)).toBe(BRAND_ORANGE)
    expect(getActivityColor(null)).toBe(BRAND_ORANGE)
    expect(getActivityColor('')).toBe(BRAND_ORANGE)
    expect(getActivityColor('Unicycling')).toBe(BRAND_ORANGE)
  })

  it('gives water and snow sports their own colour (not brand orange)', () => {
    const types = [
      'Kayaking',
      'Canoeing',
      'Rowing',
      'StandUpPaddling',
      'Surfing',
      'AlpineSki',
      'BackcountrySki',
      'NordicSki',
      'Snowshoe',
    ]
    for (const type of types) {
      expect(getActivityColor(type), type).not.toBe(BRAND_ORANGE)
    }
  })

  it('colours other aliased types like their icon family', () => {
    expect(getActivityColor('Elliptical')).toBe(getActivityColor('Run'))
    expect(getActivityColor('StairStepper')).toBe(getActivityColor('Run'))
    expect(getActivityColor('Crossfit')).toBe(getActivityColor('Workout'))
    expect(getActivityColor('Pilates')).toBe(getActivityColor('Yoga'))
    expect(getActivityColor('Handcycle')).toBe(getActivityColor('Ride'))
  })

  it('only uses valid 6-digit hex colours', () => {
    for (const [type, color] of Object.entries(ACTIVITY_COLORS)) {
      expect(color, type).toMatch(/^#[0-9a-f]{6}$/i)
    }
  })
})

describe('getActivityIconPaths', () => {
  const defaultPaths = getActivityIconPaths(undefined)

  it('returns a non-empty default icon for missing or unknown types', () => {
    expect(defaultPaths.length).toBeGreaterThan(0)
    expect(getActivityIconPaths(null)).toBe(defaultPaths)
    expect(getActivityIconPaths('')).toBe(defaultPaths)
    expect(getActivityIconPaths('Unicycling')).toBe(defaultPaths)
  })

  it('returns a dedicated icon for base types', () => {
    for (const type of [
      'Ride',
      'Run',
      'Walk',
      'Hike',
      'Swim',
      'Workout',
      'Yoga',
      'WeightTraining',
    ]) {
      expect(getActivityIconPaths(type), type).not.toBe(defaultPaths)
    }
  })

  it('resolves aliases to their base icon', () => {
    const cases: Record<string, string> = {
      VirtualRide: 'Ride',
      MountainBikeRide: 'Ride',
      Handcycle: 'Ride',
      TrailRun: 'Run',
      Elliptical: 'Run',
      AlpineSki: 'Hike',
      Snowshoe: 'Hike',
      Kayaking: 'Swim',
      Surfing: 'Swim',
      Crossfit: 'Workout',
      Pilates: 'Yoga',
    }
    for (const [alias, base] of Object.entries(cases)) {
      expect(getActivityIconPaths(alias), alias).toBe(getActivityIconPaths(base))
    }
  })
})

describe('getActivityIconSvgMarkup', () => {
  it('renders one <path> per d attribute', () => {
    const paths = getActivityIconPaths('Ride')
    const markup = getActivityIconSvgMarkup('Ride')
    expect(markup.match(/<path /g)).toHaveLength(paths.length)
    expect(markup).toContain(`<path d="${paths[0]}" />`)
  })
})

describe('getActivityShortLabel', () => {
  it('shortens known types and passes others through', () => {
    expect(getActivityShortLabel('MountainBikeRide')).toBe('MTB')
    expect(getActivityShortLabel('WeightTraining')).toBe('Weights')
    expect(getActivityShortLabel('Kayaking')).toBe('Kayaking')
    expect(getActivityShortLabel(undefined)).toBe('')
  })
})

describe('applyActivityColorsToRoot', () => {
  it('writes a custom property per type plus a default', () => {
    const el = document.createElement('div')
    applyActivityColorsToRoot(el)
    expect(el.style.getPropertyValue('--color-activity-default')).toBe(BRAND_ORANGE)
    expect(el.style.getPropertyValue('--color-activity-run')).toBe(ACTIVITY_COLORS.Run)
    expect(el.style.getPropertyValue('--color-activity-kayaking')).toBe(ACTIVITY_COLORS.Kayaking)
  })
})

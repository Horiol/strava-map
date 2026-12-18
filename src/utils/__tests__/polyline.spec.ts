import { describe, expect, it } from 'vitest'

import { decodePolyline, encodePolyline } from '../polyline'

// Reference example from Google's "Encoded Polyline Algorithm Format" docs.
const GOOGLE_ENCODED = '_p~iF~ps|U_ulLnnqC_mqNvxq`@'
const GOOGLE_COORDS: [number, number][] = [
  [38.5, -120.2],
  [40.7, -120.95],
  [43.252, -126.453],
]

function expectCoordsClose(actual: [number, number][], expected: [number, number][]) {
  expect(actual).toHaveLength(expected.length)
  actual.forEach(([lat, lng], i) => {
    expect(lat).toBeCloseTo(expected[i]![0], 5)
    expect(lng).toBeCloseTo(expected[i]![1], 5)
  })
}

describe('decodePolyline', () => {
  it('decodes the Google reference example', () => {
    expectCoordsClose(decodePolyline(GOOGLE_ENCODED), GOOGLE_COORDS)
  })

  it('returns an empty array for empty or invalid input', () => {
    expect(decodePolyline('')).toEqual([])
    expect(decodePolyline(undefined as unknown as string)).toEqual([])
    expect(decodePolyline(null as unknown as string)).toEqual([])
  })

  it('supports a custom precision', () => {
    const encoded6 = encodePolyline(GOOGLE_COORDS, 6)
    expectCoordsClose(decodePolyline(encoded6, 6), GOOGLE_COORDS)
  })
})

describe('encodePolyline', () => {
  it('encodes the Google reference example', () => {
    expect(encodePolyline(GOOGLE_COORDS)).toBe(GOOGLE_ENCODED)
  })

  it('returns an empty string for empty input', () => {
    expect(encodePolyline([])).toBe('')
  })

  it('round-trips arbitrary coordinates at 1e-5 precision', () => {
    const coords: [number, number][] = [
      [41.38879, 2.15899],
      [41.38901, 2.1601],
      [-33.86882, 151.20929],
      [0, 0],
      [-0.00001, 0.00001],
      [89.99999, -179.99999],
    ]
    expectCoordsClose(decodePolyline(encodePolyline(coords)), coords)
  })

  it('is stable when re-encoding a decoded string', () => {
    expect(encodePolyline(decodePolyline(GOOGLE_ENCODED))).toBe(GOOGLE_ENCODED)
  })
})

import { describe, expect, it } from 'vitest'
import {
  defaultDistRingVisible,
  HERO_DIST_RING_VISIBLE,
  isClassRingVisible,
  isDistMapRingsInactive,
  isMovementRingVisible,
  readDistRingVisible,
  writeDistRingVisible,
} from './heroDistRingPrefs.js'

describe('defaultDistRingVisible', () => {
  it('eigene Distanz aus, GS-Bewegungsringe an', () => {
    expect(defaultDistRingVisible()).toEqual({
      X: false,
      m1: true,
      m2: true,
      sp: true,
    })
  })
})

describe('readDistRingVisible', () => {
  it('defaultet leeres Meta', () => {
    expect(readDistRingVisible(undefined)).toEqual(defaultDistRingVisible())
  })

  it('liest gespeicherte Werte und verwirft die alten Klassen-Ringe', () => {
    const got = readDistRingVisible({
      [HERO_DIST_RING_VISIBLE]: { H: true, N: false, X: true, custom: true },
    })
    expect(got).toEqual({ X: true, m1: true, m2: true, sp: true })
  })
})

describe('filter helpers', () => {
  it('filtert Klassen- und Bewegungsringe', () => {
    const p = defaultDistRingVisible()
    expect(isClassRingVisible(p, 'X')).toBe(false)
    expect(isMovementRingVisible(p, 'sp')).toBe(true)
  })
})

describe('isDistMapRingsInactive', () => {
  it('false bei Standard-Defaults (nur GS-Ringe aktiv)', () => {
    expect(isDistMapRingsInactive(defaultDistRingVisible(), null)).toBe(false)
    expect(isDistMapRingsInactive(defaultDistRingVisible(), 10)).toBe(false)
  })

  it('true wenn alle Ring-Typen aus', () => {
    const off = { X: false, m1: false, m2: false, sp: false }
    expect(isDistMapRingsInactive(off, null)).toBe(true)
  })

  it('false wenn ein Ring-Typ aktiv', () => {
    const p = { ...defaultDistRingVisible(), m1: false, m2: false, sp: false }
    expect(isDistMapRingsInactive(p, null, true)).toBe(false)
  })

  it('X zaehlt nur mit Schwelle', () => {
    const p = { ...defaultDistRingVisible(), m1: false, m2: false, sp: false, X: true }
    expect(isDistMapRingsInactive(p, null)).toBe(true)
    expect(isDistMapRingsInactive(p, 12)).toBe(false)
  })
})

describe('writeDistRingVisible', () => {
  it('schreibt normalisiert ins Meta', () => {
    const meta = {}
    writeDistRingVisible(meta, {
      ...defaultDistRingVisible(),
      X: true,
    })
    expect(/** @type {any} */ (meta[HERO_DIST_RING_VISIBLE]).X).toBe(true)
  })
})

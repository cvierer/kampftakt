import { describe, expect, it } from 'vitest'
import {
  applyIbBeModsForIniCompute,
  computeIniFromIbBeW6,
  iniInputError,
} from './iniCompute.js'

describe('computeIniFromIbBeW6', () => {
  it('IB − BE + W6', () => {
    expect(computeIniFromIbBeW6('10', '2', '3')).toBe(11)
    expect(computeIniFromIbBeW6('10+2', '0', '1')).toBe(13)
  })
})

describe('applyIbBeModsForIniCompute', () => {
  it('zieht IB-Mod ab wie integriertes Kästchen; INI-Rechnung nutzt 8', () => {
    const adj = (_m, field) => (field === 'ib' ? -2 : 0)
    const { ib, be } = applyIbBeModsForIniCompute(
      {},
      '10',
      '0',
      12,
      1,
      Number.POSITIVE_INFINITY,
      adj
    )
    expect(ib).toBe('8')
    expect(be).toBe('0')
    expect(computeIniFromIbBeW6(ib, be, '4')).toBe(12)
  })

  it('ohne Owner-INI: Basis unverändert', () => {
    const { ib, be } = applyIbBeModsForIniCompute(
      {},
      '10',
      '1',
      null,
      1,
      Number.POSITIVE_INFINITY,
      () => -2
    )
    expect(ib).toBe('10')
    expect(be).toBe('1')
  })
})

describe('Eingabeprüfung', () => {
  it.each(['12,5', '12abc', '+12'])('IB %s: Fehler und keine INI', (ib) => {
    expect(iniInputError('ib', ib)).not.toBeNull()
    expect(computeIniFromIbBeW6(ib, '0', '3')).toBeNull()
  })

  it('unvollständiger Wurf ergibt keine INI', () => {
    expect(computeIniFromIbBeW6('12', '0', '1+')).toBeNull()
  })

  it('Wurf außerhalb 1-6: Hinweis, aber gerechnet', () => {
    expect(iniInputError('w6', '9')).not.toBeNull()
    expect(computeIniFromIbBeW6('12', '0', '9')).toBe(21)
  })

  it('gültige und leere Eingaben ohne Hinweis', () => {
    for (const [field, raw] of [['ib', '12+3'], ['be', '1,5'], ['w6', '3+4'], ['w6', '']]) {
      expect(iniInputError(field, raw)).toBeNull()
    }
  })
})

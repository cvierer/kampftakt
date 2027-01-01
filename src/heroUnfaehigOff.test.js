import { describe, expect, it } from 'vitest'
import { buildHeroAutoModRecords, computeUnfaehigSources } from './heroAutoMods.js'

const snap = { le: '4', leMax: '30', ko: '12', unfaehigThreshold: '5' }

describe('Auto-Mod unfähig abschalten', () => {
  it('Schwelle greift ohne Schalter', () => {
    expect(computeUnfaehigSources(snap, {}, undefined).leTriggered).toBe(true)
  })

  it('Schalter aus: keine LE-Grenze und kein LE-Chip „LE ≤ 5“', () => {
    const off = { heroExUnfaehigOff: true }
    expect(computeUnfaehigSources(snap, off, undefined).leTriggered).toBe(false)
    const records = buildHeroAutoModRecords(snap, { round: 1, navIni: null }, off)
    expect(JSON.stringify(records)).not.toContain('LE ≤')
    expect(JSON.stringify(records)).not.toContain('auto-le-unfaehig')
  })
})

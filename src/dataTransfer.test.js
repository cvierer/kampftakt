// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./combatRoom.js', () => ({
  getCombat: vi.fn(() => ({ started: false, round: 1 })),
  getIniTieOrder: vi.fn(() => []),
}))

const { buildDataFile, parseDataFile } = await import('./dataFile.js')
const { applyHeroData, sanitizeHeroData } = await import('./heroData.js')
const saved = await import('./savedHeroes.js')

const hero = () => ({
  initiative: '14',
  heroExLe: '12',
  heroExLeMax: '30',
  heroExAt: '13',
  hzKopfRs: '2',
  hzKopfW: 1,
  heroExRev: 4,
  heroExMods: [{ id: 'a', field: 'at', delta: -2, duration: 3 }],
  heroGroup: [1],
})

beforeEach(() => localStorage.clear())

describe('Heldendaten', () => {
  it('übernimmt nur bekannte, gültige Felder', () => {
    const data = sanitizeHeroData({
      ...hero(),
      fremd: 'x',
      heroExPa: { nested: true },
      heroBgColor: 'red;background:url(x)',
      heroExMods: [{ field: 'gibtsnicht', delta: 1 }, { field: 'at', delta: 'x' }],
    })
    expect(data).not.toHaveProperty('initiative')
    expect(data).not.toHaveProperty('heroExRev')
    expect(data).not.toHaveProperty('fremd')
    expect(data).not.toHaveProperty('heroExPa')
    expect(data).not.toHaveProperty('heroBgColor')
    expect(data.heroExMods).toEqual([])
  })

  it('lädt mit und ohne Zustand, der Kampfstand bleibt', () => {
    const file = sanitizeHeroData(hero())
    const full = { initiative: '7', heroExLe: '1', heroExAt: '2', heroExRev: 1 }
    applyHeroData(full, file, { withState: true })
    expect(full).toMatchObject({ initiative: '7', heroExLe: '12', heroExAt: '13', hzKopfW: 1 })
    expect(full.heroExRev).toBe(2)

    const keep = { heroExLe: '1', hzKopfW: 3 }
    applyHeroData(keep, file, { withState: false })
    expect(keep).toMatchObject({ heroExLe: '1', hzKopfW: 3, heroExAt: '13' })
    expect(keep).not.toHaveProperty('heroExMods')
  })
})

describe('Dateiformat', () => {
  it('liest, was es schreibt', () => {
    const text = buildDataFile('heroes', [{ name: 'Alrun', data: hero() }])
    expect(parseDataFile(text, 'heroes')[0].name).toBe('Alrun')
  })

  it('lehnt falsche oder kaputte Dateien ab', () => {
    expect(() => parseDataFile('{', 'heroes')).toThrow('JSON')
    expect(() => parseDataFile('{"entries":[]}', 'heroes')).toThrow('nicht aus diesem Tool')
    const text = buildDataFile('heroes', [{ name: 'A', data: hero() }])
    expect(() => parseDataFile(text, 'templates')).toThrow('Helden')
    expect(() => parseDataFile(text.replace('"version": 1', '"version": 9'), 'heroes')).toThrow(
      'Dateiversion'
    )
  })
})

describe('Gesicherte Helden', () => {
  /* Je Reiter der Helden-Einstellungen mindestens ein Wert, dazu der Heldenblock. */
  const configured = {
    ...hero(),
    heroExtraAngCount: 1,
    heroExtraParCount: 1,
    heroAbwSplit: 2,
    heroAtPenaltyZat: 7,
    heroAtPenaltyPaAt: 3,
    heroPaPenaltyAtPa: 5,
    heroPaAtAllowed: false,
    heroPlayerSettingsAllowed: false,
    convertAllowEntireRound: true,
    heroActionPoolMax: 3,
    heroFaMax: 4,
    lhActionsPerKr: 1,
    lhTriggerIniStep: -6,
    heroDeathMode: 'lt0',
    heroExUnfaehigThreshold: '4',
    heroDistClassXSchritt: 12,
    heroDistRingVisible: { X: true, m1: false, m2: true, sp: false },
    heroBgColor: '#aa3300',
  }

  it('stellt Einstellungen und aktuelle Werte auf einem leeren Token wieder her', () => {
    saved.saveHeroes([{ name: 'Alrun', data: sanitizeHeroData(configured) }])
    const token = {}
    applyHeroData(token, saved.readSavedHeroes()[0].data, { withState: true })
    const { initiative, heroExRev, ...expected } = configured
    expect(token).toMatchObject(expected)
  })

  it('h\u00e4lt je Held einen Stand und ersetzt gleiche Namen', () => {
    saved.saveHeroes([{ name: 'Bero', data: { heroExAt: '1' } }])
    saved.saveHeroes([{ name: 'Alrun', data: { heroExAt: '2' } }])
    saved.saveHeroes([{ name: 'Bero', data: { heroExAt: '3' } }])
    expect(saved.readSavedHeroes().map((e) => [e.name, e.data.heroExAt])).toEqual([
      ['Alrun', '2'],
      ['Bero', '3'],
    ])
    saved.deleteSavedHeroes(['Bero'])
    expect(saved.readSavedHeroes().map((e) => e.name)).toEqual(['Alrun'])
  })

  it('nummeriert gleiche Namen beim Sichern', () => {
    expect(saved.uniqueNames([{ name: 'Ork' }, { name: 'Ork' }]).map((e) => e.name)).toEqual([
      'Ork',
      'Ork (2)',
    ])
  })
})

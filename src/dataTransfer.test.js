// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./combatRoom.js', () => ({
  getCombat: vi.fn(() => ({ started: false, round: 1 })),
  getIniTieOrder: vi.fn(() => []),
}))

const { buildDataFile, parseDataFile } = await import('./dataFile.js')
const { applyHeroData, applyOwnTemplateToMeta, sanitizeHeroData } = await import('./heroData.js')
const own = await import('./ownTemplates.js')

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

describe('Eigene Vorlagen', () => {
  it('speichert ohne Zustand und wendet frisch an', () => {
    own.saveOwnTemplate('Torwächter', hero())
    const template = own.findOwnTemplate('Torwächter')
    expect(template.data).not.toHaveProperty('heroExLe')
    expect(template.data).not.toHaveProperty('heroExMods')
    const m = { heroExLe: '1', hzKopfW: 2 }
    applyOwnTemplateToMeta(m, template, { fresh: true, w6: 3 })
    expect(m).toMatchObject({ heroExLe: '30', hzKopfRs: '2', heroExW6: '3' })
    expect(m.heroExTemplate).toBe('own:Torwächter')
    expect(m).not.toHaveProperty('hzKopfW')
  })

  it('löst gleiche Namen beim Import wie gewählt auf', () => {
    own.saveOwnTemplate('A', hero())
    const entries = [{ name: 'A', data: { heroExAt: '5' } }]
    expect(own.importOwnTemplates(entries, 'skip')).toBe(0)
    own.importOwnTemplates(entries, 'keep')
    expect(own.readOwnTemplates().map((t) => t.name)).toEqual(['A', 'A (2)'])
    own.importOwnTemplates(entries, 'replace')
    expect(own.findOwnTemplate('A').data.heroExAt).toBe('5')
  })
})

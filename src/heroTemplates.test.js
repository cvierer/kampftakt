import { describe, expect, it, vi } from 'vitest'
import * as K from './heroExMetaKeys.js'
import {
  TEMPLATE_MANAGED_KEYS,
  TEMPLATE_UNTOUCHED_KEYS,
  TEMPLATE_VALUE_FIELDS,
} from './heroTemplateFields.js'
import {
  HERO_TEMPLATES,
  searchTemplates,
  templateArmor,
  templateZoneSetup,
} from './heroTemplates.js'
import { TEMPLATE_SEARCH_TERMS, templateLabel } from './heroTemplateSearchTerms.js'
import { hzRsKey, hzWKey } from './hitZoneMeta.js'
import {
  effectiveWappenForHero,
  validateSlot9W20Overlap,
  validateW20Coverage,
} from './wappenDefs.js'

vi.mock('./combatRoom.js', () => ({
  getCombat: vi.fn(() => ({ started: false, round: 1 })),
  getIniTieOrder: vi.fn(() => []),
}))

const { applyTemplateToMeta, fillEmptyInitiative, rollW6 } = await import(
  './heroTemplateApply.js'
)

const byName = (name) => HERO_TEMPLATES.find((t) => t.name === name)
const apply = (m, name, fresh = true) => {
  applyTemplateToMeta(m, byName(name), { fresh, w6: 4, room: {} })
  return m
}

describe('Vorlagen-Daten', () => {
  it('enthält 58 eindeutige, vollständige Vorlagen', () => {
    expect(HERO_TEMPLATES).toHaveLength(58)
    expect(new Set(HERO_TEMPLATES.map((t) => t.name)).size).toBe(58)
    for (const t of HERO_TEMPLATES) {
      for (const { id, column } of TEMPLATE_VALUE_FIELDS) {
        if (column) expect(t.values[id], `${t.name}.${id}`).toMatch(/^\d/)
      }
      for (const rs of Object.values(t.rs)) expect(rs, t.name).toMatch(/^\d+$/)
    }
  })

  it('jeder Heldenblock-Schlüssel ist in der Feldliste eingeordnet', () => {
    const listed = [
      ...TEMPLATE_VALUE_FIELDS.flatMap((f) => f.keys),
      ...TEMPLATE_MANAGED_KEYS,
      ...TEMPLATE_UNTOUCHED_KEYS,
    ]
    const all = Object.entries(K)
      .filter(([name]) => /^HERO_(EX|DEATH)_/.test(name))
      .map(([, key]) => key)
    expect([...listed].sort()).toEqual([...all].sort())
  })

  it('jede Körperform deckt W20 1–20 lückenlos ab und hat RS je Zone', () => {
    for (const t of HERO_TEMPLATES) {
      const zones = templateZoneSetup(t.body)
      const defs = effectiveWappenForHero(
        {
          heroExWappenTemplate: zones.template,
          heroExWappenOverride: zones.override,
        },
        {}
      )
      expect(validateW20Coverage(defs).ok, t.name).toBe(true)
      expect(validateSlot9W20Overlap(defs).ok, t.name).toBe(true)
      const active = defs.filter((d) => d.active).map((d) => d.id)
      expect(Object.keys(templateArmor(t)).sort(), t.name).toEqual(active.sort())
    }
  })

  it('sucht ohne Umlaute und zieht den Token-Namen nach oben', () => {
    expect(searchTemplates('räuber').map((t) => t.name)).toContain('Raeuberhauptmann')
    expect(searchTemplates('', 'Wolf 3')[0].name).toBe('Wolf')
  })
})

describe('applyTemplateToMeta', () => {
  it('schreibt alle Werte der Vorlage', () => {
    const m = apply({ initiative: '', heroExRev: 2 }, 'Ritter')
    const t = byName('Ritter')
    for (const { id, keys } of TEMPLATE_VALUE_FIELDS) {
      for (const key of keys) {
        const empty = t.values[id] === '' || (id === 'ae' && t.values[id] === '0')
        expect(m[key], key).toBe(empty ? undefined : t.values[id])
      }
    }
    expect(m.heroExW6).toBe('4')
    expect(m.heroExRev).toBe(3)
    expect(m[hzRsKey('kopf')]).toBe('4')
    expect(m[hzRsKey('brust')]).toBe('5')
  })

  it('frisch: setzt LE voll und löscht Wunden und Mods', () => {
    const old = { heroExLe: '3', [hzWKey('kopf')]: 2, heroExMods: [{ id: 'x' }] }
    const m = apply({ ...old }, 'Wolf')
    expect(m.heroExLe).toBe('26')
    expect(m[hzWKey('kopf')]).toBeUndefined()
    expect(m.heroExMods).toBeUndefined()
  })

  it('nicht frisch: behält LE, Wunden und Mods', () => {
    const old = { heroExLe: '3', [hzWKey('kopf')]: 2, heroExMods: [{ id: 'x' }] }
    const m = apply({ ...old }, 'Ork', false)
    expect(m.heroExLe).toBe('3')
    expect(m.heroExLeMax).toBe('38')
    expect(m[hzWKey('kopf')]).toBe(2)
    expect(m.heroExMods).toHaveLength(1)
  })

  it('Tier → Mensch räumt Tier-Regeln und Tier-Zonen ab', () => {
    const m = apply({}, 'Baer')
    expect(m.heroDeathMode).toBe('lt0')
    expect(m.heroExFk).toBeUndefined()
    expect(m.heroExWappenOverride).toHaveLength(3)
    apply(m, 'Schuetze')
    expect(m.heroDeathMode).toBeUndefined()
    expect(m.heroExShowFk).toBeUndefined()
    expect(m.heroExWappenOverride).toBeUndefined()
    expect(m.hzRumpfRs).toBeUndefined()
    expect(m.heroExFk).toBe('15')
  })

  it('füllt nur eine leere INI aus IB − BE + W6', () => {
    const empty = apply({ initiative: '' }, 'Wolf')
    fillEmptyInitiative(empty)
    expect(empty.initiative).toBe('14')
    const kept = apply({ initiative: '7' }, 'Wolf')
    fillEmptyInitiative(kept)
    expect(kept.initiative).toBe('7')
  })

  it('wechselt das Zusatzfeld zwischen GW, LO und KE und räumt es ab', () => {
    const extra = (m) => [m.heroExExtraField, m.heroExGw, m.heroExLo, m.heroExKe]
    const m = apply({}, 'Wolf')
    expect(extra(m)).toEqual(['gw', '5', undefined, undefined])
    apply(m, 'Wachhund')
    expect(extra(m)).toEqual(['lo', undefined, '10', undefined])
    apply(m, 'Priester')
    expect(extra(m)).toEqual(['ke', undefined, undefined, '20'])
    apply(m, 'Raeuber')
    expect(extra(m)).toEqual([undefined, undefined, undefined, undefined])
  })

  it('nicht frisch: behält die erspielte Loyalität', () => {
    const m = apply({ heroExExtraField: 'lo', heroExLo: '14' }, 'Wachhund', false)
    expect(m.heroExLo).toBe('14')
  })

  it('Vogel: Kopf, Rumpf und Flügel', () => {
    const zones = templateZoneSetup('vogel').override
    expect(zones.map((z) => z.label)).toEqual(['Kopf', 'Rumpf', 'Flügel'])
  })

  it('Suche: Begriffe treffen direkt', () => {
    const names = (q) => searchTemplates(q).map((t) => t.name)
    expect(names('katze')).toEqual(expect.arrayContaining(['Hauskatze', 'Grosses_Raubtier']))
    expect(names('untot')).toContain('Mumie')
    expect(names('bär')).toEqual(names('baer'))
  })

  it('Suchbegriffe zeigen auf vorhandene Vorlagen, Anzeige mit Umlauten', () => {
    for (const name of Object.values(TEMPLATE_SEARCH_TERMS).join(' ').split(' ')) {
      expect(byName(name), name).toBeDefined()
    }
    expect(templateLabel('Daemon')).toBe('Dämon')
    expect(templateLabel('Grosses_Raubtier')).toBe('Großes_Raubtier')
    expect(templateLabel('Raeuberhauptmann')).toBe('Räuberhauptmann')
  })

  it('merkt sich die angewendete Vorlage am Token', () => {
    expect(apply({}, 'Wolf').heroExTemplate).toBe('Wolf')
  })

  it('würfelt 1 bis 6', () => {
    expect(rollW6(() => 0)).toBe(1)
    expect(rollW6(() => 0.999999)).toBe(6)
  })
})

// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ items: [], writes: 0, combat: { started: false, round: 1 } }))
vi.mock('./combatRoom.js', () => ({
  getCombat: () => env.combat,
  getIniTieOrder: () => [],
  onCombatChange: () => () => {},
}))

vi.mock('@owlbear-rodeo/sdk', () => ({
  default: {
    isAvailable: false,
    onReady: () => {},
    scene: {
      grid: { getDpi: async () => 100 },
      items: {
        getItems: async () => env.items,
        updateItems: async (ids, fn) => {
          env.writes += 1
          fn(env.items.filter((i) => ids.includes(i.id)))
        },
      },
    },
  },
  isImage: () => false,
  isLabel: () => false,
}))
vi.mock('./editAccess.js', () => ({ isGmSync: () => true, canEditSceneItem: () => true }))

import { readHeroExMods } from './heroExMods.js'
import { resetHeroModsInMeta } from './heroModCombat.js'
import { HERO_EXPAND_BODY_NAV_SYNC } from './heroExMetaKeys.js'
import { mountHeroExpandBlock } from './iniModMeta.js'
import { MOD_ZONE_KEY } from './modZoneData.js'
import { syncModZones } from './modZoneSync.js'
import { TRACKER_ITEM_META_KEY } from './participants.js'

const hero = (id, extra) => ({
  id,
  name: id,
  position: { x: 150, y: 150 },
  metadata: {
    [TRACKER_ITEM_META_KEY]: { initiative: '12', heroExMu: '12', ...extra },
  },
})
const zone = (config) => ({
  id: 'zone',
  type: 'SHAPE',
  shapeType: 'RECTANGLE',
  position: { x: 100, y: 100 },
  width: 200,
  height: 100,
  metadata: {
    [MOD_ZONE_KEY]: { name: 'Sumpf', mods: [{ field: 'mu', delta: -2 }], ...config },
  },
})
const item = (id) => env.items.find((i) => i.id === id)
const mods = (id) => readHeroExMods(item(id).metadata[TRACKER_ITEM_META_KEY])
const view = (id) => mods(id).map((m) => [m.field, m.delta, m.label])
const scene = (...items) => {
  env.items = items
  env.writes = 0
}
const sync = () => syncModZones(env.items)

describe('Zonenmods', () => {
  beforeEach(() => scene(zone(), hero('HeldA'), hero('HeldB', { heroGroup: [2] })))

  it('trägt beim Betreten alle in einem Vorgang ein und schreibt danach nichts', async () => {
    await sync()
    expect(view('HeldA')).toEqual([['mu', -2, 'Sumpf']])
    expect(view('HeldB')).toEqual([['mu', -2, 'Sumpf']])
    expect(env.writes).toBe(1)
    await sync()
    expect(env.writes).toBe(1)
  })

  it('entfernt beim Verlassen nur den Zonenmod', async () => {
    const manual = { id: 'x', field: 'mu', delta: 1, duration: 1, permanent: true }
    item('HeldA').metadata[TRACKER_ITEM_META_KEY].heroExMods = [manual]
    await sync()
    expect(mods('HeldA')).toHaveLength(2)
    item('HeldA').position = { x: 0, y: 0 }
    await sync()
    expect(mods('HeldA').map((m) => m.id)).toEqual(['x'])
  })

  it('wirkt nur auf die Zielgruppe und folgt Änderungen der Zone', async () => {
    env.items[0] = zone({ groups: [2] })
    await sync()
    expect(mods('HeldA')).toEqual([])
    expect(mods('HeldB')).toHaveLength(1)
    env.items[0] = zone({ groups: [2], mods: [{ field: 'mu', delta: -4 }] })
    await sync()
    expect(view('HeldB')).toEqual([['mu', -4, 'Sumpf']])
    env.items[0] = zone({ on: false })
    await sync()
    expect(mods('HeldB')).toEqual([])
  })

  it('überspringt fehlende Werte mit Hinweis', async () => {
    const both = [{ field: 'at', delta: -1 }, { field: 'mu', delta: -1 }]
    scene(zone({ mods: both }), hero('HeldA'))
    expect(await sync()).toEqual(['AT übersprungen bei HeldA'])
    expect(view('HeldA')).toEqual([['mu', -1, 'Sumpf']])
  })

  it('räumt auf, wenn die Zone gelöscht wird', async () => {
    await sync()
    env.items = env.items.filter((i) => i.id !== 'zone')
    await sync()
    expect(mods('HeldA')).toEqual([])
  })
})

describe('Zonenmod am Heldenblock', () => {
  it('zeigt Zonenname und Marke, ohne × und ohne Bearbeiten', async () => {
    scene(zone(), hero('HeldA'))
    await sync()
    const container = document.body.appendChild(document.createElement('div'))
    mountHeroExpandBlock(container, {
      itemId: 'HeldA',
      meta: item('HeldA').metadata[TRACKER_ITEM_META_KEY],
      canEdit: true,
      displayName: 'HeldA',
    })
    await new Promise((r) => setTimeout(r, 20))
    const chip = container.querySelector('.init-hero-ex__mod-chip-card')
    expect(chip.textContent).toContain('Sumpf')
    expect(chip.querySelector('.init-hero-ex__mod-chip-card__group').textContent).toBe('Z')
    expect(chip.querySelector('.init-hero-ex__mod-chip-card__x').style.display).toBe('none')
    expect(chip.classList.contains('init-hero-ex__mod-chip-card--readonly')).toBe(true)
    container.remove()
  })
})
describe('Zonenmods: Ableiten, Dauer, Aufsummieren', () => {
  const attrs = () =>
    Object.fromEntries(['Mu', 'Kl', 'In', 'Ff', 'Ge', 'Kk', 'Ko'].map((a) => [`heroEx${a}`, '12']))
  const meta = (id) => item(id).metadata[TRACKER_ITEM_META_KEY]
  const own = (id) => mods(id).filter((m) => !m.derivedDynamic)

  beforeEach(() => {
    env.combat = { started: false, round: 1 }
  })

  it('leitet je Held ab, rechnet die Werte aus und ruht danach', async () => {
    const z = zone({ derive: true, mods: [{ field: 'mu', delta: -6 }] })
    scene(z, hero('HeldA', attrs()), hero('HeldB'))
    expect(await sync()).toEqual(['Ableitung \u00fcbersprungen bei HeldB'])
    const at = mods('HeldA').find((m) => m.field === 'at')
    expect(at.derivedDynamic).toBe(true)
    expect(at.delta).toBeLessThan(0)
    expect(mods('HeldB').map((m) => m.field)).toEqual(['mu'])
    env.writes = 0
    await sync()
    expect(env.writes).toBe(0)
    meta('HeldA').heroExMu = '12'
    item('HeldA').position = { x: 0, y: 0 }
    await sync()
    expect(mods('HeldA')).toEqual([])
  })

  it('l\u00e4sst Abgelaufenes weg, bis der Held die Zone neu betritt', async () => {
    env.combat = { started: true, round: 2 }
    scene(zone({ mods: [{ field: 'mu', delta: -2, duration: 1, accrual: 'round' }] }), hero('HeldA'))
    await sync()
    expect(own('HeldA').map((m) => [m.addedRound, m.duration, m.accrual])).toEqual([[2, 1, 'round']])
    env.combat = { started: true, round: 3 }
    await sync()
    expect(mods('HeldA')).toEqual([])
    await sync()
    expect(mods('HeldA')).toEqual([])
    item('HeldA').position = { x: 0, y: 0 }
    await sync()
    expect(meta('HeldA')).not.toHaveProperty('modZoneEntry')
    item('HeldA').position = { x: 150, y: 150 }
    await sync()
    expect(own('HeldA').map((m) => m.addedRound)).toEqual([3])
  })

  it('beginnt nach Zonen\u00e4nderung und neuem Kampf von vorn', async () => {
    env.combat = { started: true, round: 4 }
    const rows = (delta) => [{ field: 'mu', delta, accrual: 'round' }]
    scene(zone({ mods: rows(-1) }), hero('HeldA'))
    await sync()
    env.combat = { started: true, round: 6 }
    env.items[0] = zone({ mods: rows(-2) })
    await sync()
    expect(own('HeldA').map((m) => [m.delta, m.addedRound])).toEqual([[-2, 6]])
    env.combat = { started: true, round: 1 }
    resetHeroModsInMeta(meta('HeldA'), { removeTimed: true })
    await sync()
    expect(own('HeldA').map((m) => m.addedRound)).toEqual([1])
  })
})
describe('Zonenmods: bleibender LE-Verlust', () => {
  const meta = () => item('HeldA').metadata[TRACKER_ITEM_META_KEY]
  const le = () => meta().heroExLe
  const inRound = async (round) => {
    env.combat = { started: true, round }
    await sync()
  }
  const fire = (extra) =>
    scene(
      zone({ mods: [{ field: 'le', delta: -2, accrual: 'round', ...extra }] }),
      hero('HeldA', { heroExLe: '20', heroExLeMax: '30' })
    )

  it('bucht je Runde einmal, nie doppelt und bleibt beim Verlassen', async () => {
    fire()
    await inRound(2)
    expect(le()).toBe('20')
    await inRound(3)
    await inRound(3)
    await inRound(2)
    await inRound(3)
    expect(le()).toBe('18')
    await inRound(5)
    expect(le()).toBe('14')
    item('HeldA').position = { x: 0, y: 0 }
    await inRound(5)
    expect(mods('HeldA').filter((m) => m.bundleId === 'modzone-zone')).toEqual([])
    expect(le()).toBe('14')
  })

  it('h\u00f6rt nach \u201ef\u00fcr N\u201c auf und entfernt das K\u00e4stchen', async () => {
    fire({ duration: 2 })
    for (const round of [1, 2, 3, 4, 5]) await inRound(round)
    expect(le()).toBe('16')
    expect(mods('HeldA')).toEqual([])
  })

  it('heilt h\u00f6chstens bis LE max und bucht nicht ohne Kampf', async () => {
    fire({ delta: 9 })
    await inRound(1)
    await inRound(4)
    expect(le()).toBe('30')
    env.combat = { started: false, round: 1 }
    fire()
    await sync()
    await sync()
    expect(le()).toBe('20')
  })

  it('bucht \u201ejede Aktion\u201c beim Weiterschalten', async () => {
    fire({ accrual: 'action' })
    for (const round of [1, 2, 3]) await inRound(round)
    expect(Number(le())).toBeLessThan(18)
  })
})

describe('Offener Heldenblock beim Weiterschalten', () => {
  it('zieht aufsummierende Mods nach', async () => {
    const settle = () => new Promise((r) => setTimeout(r, 30))
    env.combat = { started: true, round: 1 }
    const meta = {
      initiative: '12',
      heroExAt: '14',
      heroExMods: [
        { id: 'a', field: 'at', delta: -1, duration: 1, permanent: true, accrual: 'round', addedRound: 1 },
      ],
    }
    const container = document.body.appendChild(document.createElement('div'))
    mountHeroExpandBlock(container, { itemId: 'h', meta, canEdit: true, displayName: 'h' })
    env.combat = { started: true, round: 2 }
    container[HERO_EXPAND_BODY_NAV_SYNC](meta)
    await settle()
    const chip = () => container.querySelector('.init-hero-ex__mod-chip-card').textContent
    const before = chip()
    env.combat = { started: true, round: 4 }
    container[HERO_EXPAND_BODY_NAV_SYNC](meta)
    await settle()
    expect(chip()).not.toBe(before)
    expect(chip()).toContain('3')
    container.remove()
  })
})
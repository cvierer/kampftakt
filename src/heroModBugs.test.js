import { beforeEach, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({
  combat: { started: false, round: 1 },
  items: [],
  /** Was getItems liefert; null = aktueller Stand. */
  snapshot: null,
}))

vi.mock('@owlbear-rodeo/sdk', () => ({
  default: {
    isAvailable: false,
    onReady: () => {},
    scene: {
      items: {
        getItems: async () => env.snapshot ?? env.items,
        updateItems: async (ids, fn) => fn(env.items.filter((i) => ids.includes(i.id))),
      },
    },
  },
  isImage: () => false,
  isLabel: () => false,
}))
vi.mock('./combatRoom.js', () => ({ getCombat: () => env.combat }))
vi.mock('./editAccess.js', () => ({ isGmSync: () => true, canEditSceneItem: () => true }))

import {
  applyBundleRemovalCleanup,
  patchHeroExModsWithAutoBundles,
  snapshotFromTrackerMeta,
} from './heroAutoMods.js'
import { pruneExpiredMods, readHeroExMods } from './heroExMods.js'
import {
  advanceHeroModsAfterNav,
  advanceHeroModsInMeta,
  resetHeroModsInMeta,
} from './heroModCombat.js'
import { readOwnerIniReferenceForMods } from './ownerIniReference.js'
import { TRACKER_ITEM_META_KEY } from './participants.js'

const wounded = () => ({
  initiative: '12',
  heroExLe: '30',
  heroExLeMax: '30',
  heroExKo: '12',
  heroExWs: '6',
  hzBrustW: 3,
})
const patch = (m, round) =>
  patchHeroExModsWithAutoBundles(m, snapshotFromTrackerMeta(m), { round, navIni: 12 })
const bleedMods = (m) => readHeroExMods(m).filter((x) => x.bundleId === 'auto-blutend')

beforeEach(() => {
  env.combat = { started: false, round: 1 }
  env.items = []
  env.snapshot = null
})

describe('Blutung', () => {
  it('behält ihre Startrunde bei jeder Neuberechnung', () => {
    const m = wounded()
    patch(m, 1)
    expect(bleedMods(m)).toHaveLength(1)
    patch(m, 5)
    expect(bleedMods(m)[0].addedRound).toBe(1)
  })

  it('bleibt nach Entfernen mit × weg', () => {
    const m = wounded()
    patch(m, 1)
    applyBundleRemovalCleanup(m, 'auto-blutend', { round: 1, navIni: 12 })
    expect(bleedMods(m)).toHaveLength(0)
  })
})

describe('INI für die Mod-Dauer', () => {
  const meta = { heroExIb: '10', heroExBe: '1', heroExW6: '2', initiative: '7' }

  it('ist im Kampf die INI aus der Liste', () => {
    env.combat = { started: true, round: 2 }
    expect(readOwnerIniReferenceForMods(meta)).toBe(7)
  })
})

describe('Aufräumen abgelaufener Mods', () => {
  it('behält einen Mod, der inzwischen dazugekommen ist', async () => {
    const mod = (id, extra) => ({
      id,
      field: 'mu',
      delta: -1,
      duration: 1,
      addedRound: 1,
      addedNavIni: 12,
      ...extra,
    })
    const item = (mods) => ({
      id: 'h',
      metadata: { [TRACKER_ITEM_META_KEY]: { initiative: '12', heroExMods: mods } },
    })
    env.snapshot = [item([mod('alt')])]
    env.items = [item([mod('alt'), mod('neu', { permanent: true })])]
    await pruneExpiredMods('h', 12, 3, 12)
    const left = env.items[0].metadata[TRACKER_ITEM_META_KEY].heroExMods
    expect(left.map((x) => x.id)).toEqual(['neu'])
  })
})

describe('Blutung als LE-Buchung', () => {
  const to = (m, round) => advanceHeroModsInMeta(m, { round, navIni: 12 })

  it('bucht jede neue Runde genau einmal, auch nach Zurück', () => {
    const m = wounded()
    patch(m, 1)
    to(m, 1)
    expect(m.heroExLe).toBe('30')
    to(m, 2)
    to(m, 2)
    to(m, 1)
    to(m, 2)
    expect(m.heroExLe).toBe('29')
    to(m, 3)
    expect(m.heroExLe).toBe('28')
  })

  it('lässt verlorene LE nach dem Heilen der Wunde weg', () => {
    const m = wounded()
    patch(m, 1)
    to(m, 2)
    delete m.hzBrustW
    patch(m, 2)
    to(m, 3)
    expect(bleedMods(m)).toHaveLength(0)
    expect(m.heroExLe).toBe('29')
  })

  it('zieht beim Unterschreiten einer Schwelle die Automatik nach', () => {
    const m = { ...wounded(), heroExLe: '16' }
    patch(m, 1)
    const band = () => readHeroExMods(m).filter((x) => x.bundleId === 'auto-le-band')
    expect(band()).toHaveLength(0)
    to(m, 2)
    to(m, 3)
    expect(m.heroExLe).toBe('14')
    expect(band().length).toBeGreaterThan(0)
  })

  it('schreibt nach dem Weiterschalten nur bei Änderungen', async () => {
    const m = wounded()
    patch(m, 1)
    env.items = [{ id: 'h', metadata: { [TRACKER_ITEM_META_KEY]: m } }]
    expect(await advanceHeroModsAfterNav(env.items, { round: 1, navIni: 12 })).toBe(false)
    expect(await advanceHeroModsAfterNav(env.items, { round: 2, navIni: 12 })).toBe(true)
    expect(env.items[0].metadata[TRACKER_ITEM_META_KEY].heroExLe).toBe('29')
  })
})

describe('Kampfstart und Kampfende', () => {
  const mods = () => [
    { id: 'zeit', field: 'mu', delta: -2, duration: 2, addedRound: 6, bundleId: 'p' },
    { id: 'kind', field: 'at', delta: -1, duration: 1, addedRound: 6, permanent: true, parentBundleId: 'p' },
    { id: 'fest', field: 'kl', delta: -1, duration: 1, addedRound: 6, permanent: true },
  ]
  const after = (removeTimed) => {
    const m = { heroExMods: mods(), heroExBleedRound: 6 }
    resetHeroModsInMeta(m, { removeTimed })
    expect(m).not.toHaveProperty('heroExBleedRound')
    return m.heroExMods.map((x) => [x.id, x.addedRound])
  }

  it('Start: alle Mods zählen ab Runde 1', () => {
    expect(after(false)).toEqual([['zeit', 1], ['kind', 1], ['fest', 1]])
  })

  it('Ende: befristete samt Ableitungen entfallen, dauerhafte bleiben', () => {
    expect(after(true)).toEqual([['fest', 1]])
  })
})
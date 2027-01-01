import { beforeEach, describe, expect, it, vi } from 'vitest'

const { itemMetaRef, updateItems, stampsRef } = vi.hoisted(() => {
  const stampsRef = { current: { anchorId: null, entries: [] } }
  /** @type {{ current: Record<string, unknown> }} */
  const itemMetaRef = { current: {} }
  const updateItems = vi.fn(async (_ids, fn) => {
    const key = 'kampftakt.tracker/metadata'
    const drafts = [{ metadata: { [key]: structuredClone(itemMetaRef.current) } }]
    fn(drafts)
    itemMetaRef.current = drafts[0].metadata[key]
  })
  return { itemMetaRef, updateItems, stampsRef }
})

vi.mock('@owlbear-rodeo/sdk', () => ({
  isImage: () => false,
  isLabel: () => false,
  default: {
    scene: {
      items: {
        getItems: vi.fn(async () => [
          {
            id: 'hero-1',
            metadata: {
              'kampftakt.tracker/metadata': itemMetaRef.current,
            },
          },
        ]),
        updateItems,
      },
    },
    room: {
      getMetadata: vi.fn(async () => ({
        'kampftakt.tracker/actionStamps': stampsRef.current,
      })),
    },
  },
}))

vi.mock('./editAccess.js', () => ({
  canEditSceneItem: vi.fn(() => true),
  isGmSync: vi.fn(() => true),
}))

vi.mock('./combatRoom.js', async (importOriginal) => ({
  ...(await importOriginal()),
  getCombat: vi.fn(() => ({ started: true, round: 1, currentItemId: 'hero-1' })),
  patchActionStamps: vi.fn(async (fn) => {
    stampsRef.current = fn(stampsRef.current)
  }),
  ACTION_STAMPS_KEY: 'kampftakt.tracker/actionStamps',
}))

import {
  KR_ABW,
  KR_ANG,
  KR_FIRST_SLOT_KIND,
  KR_LH_VOID_BY_TRANSFER,
  KR_PRIMARY_VOID_BY_ABW_TRANSFER,
  patchKrCyclePrimarySlotKind,
  patchKrStampAbwFromCharge,
  patchKrStampParadeExtraFromCharge,
  undoKrActionStamp,
} from './krCounters.js'
import {
  HERO_PA_PENALTY_AT_PA,
  normalizePaPenalty,
  shieldPaPenaltyValue,
} from './shieldPaPenalty.js'
import {
  abwSplitBlocksTransfer,
  abwSplitRemaining,
  resetAbwSplit,
} from './krAbwSplit.js'
import { SHARED_HERO_SETTINGS } from './heroSharedSettings.js'

const emptied = {
  [KR_FIRST_SLOT_KIND]: 'uo',
  [KR_PRIMARY_VOID_BY_ABW_TRANSFER]: true,
}

const meta = (extra = {}) => ({
  initiative: '15',
  phases: { links: [] },
  krFirstSlotKind: 'ang',
  krAng: 0,
  [KR_ABW]: 0,
  heroAbwSplit: 2,
  ...extra,
})
const stamp = () => patchKrStampAbwFromCharge('hero-1')
const undoLast = () => undoKrActionStamp(stampsRef.current.entries.at(-1).id)
const left = () => abwSplitRemaining(itemMetaRef.current)

beforeEach(() => {
  itemMetaRef.current = meta()
  stampsRef.current = { anchorId: null, entries: [] }
})

describe('Parade aufspalten: Anzeige', () => {
  it.each([
    ['aus', meta({ heroAbwSplit: undefined }), 0],
    ['/2', meta(), 2],
    ['/3', meta({ heroAbwSplit: 3 }), 3],
    ['Zusatzparade hat Vorrang', meta({ heroExtraParCount: 1 }), 0],
    ['kein Schild', meta({ [KR_ABW]: 1 }), 0],
    ['nur das umgewandelte Schild', meta({ ...emptied, [KR_ABW]: 0 }), 0],
  ])('%s', (_name, m, expected) => {
    expect(abwSplitRemaining(m)).toBe(expected)
  })
})

describe('Parade aufspalten: Stempeln und Zurücknehmen', () => {
  it('Schild bleibt bis zur letzten Teilparade', async () => {
    expect(await stamp()).toBe(true)
    expect(itemMetaRef.current[KR_ABW]).toBe(0)
    expect(left()).toBe(1)
    expect(await stamp()).toBe(true)
    expect(itemMetaRef.current[KR_ABW]).toBe(1)
    expect(left()).toBe(0)
    expect(stampsRef.current.entries.map((e) => e.abwSplit)).toEqual([true, true])
    expect(itemMetaRef.current.krMotherPrimaryUsedThisRound).toBe(1)
  })

  it('Zurücknehmen stellt Teilparaden und Schild wieder her', async () => {
    await stamp()
    await stamp()
    await undoLast()
    expect(itemMetaRef.current[KR_ABW]).toBe(0)
    expect(left()).toBe(1)
    await undoLast()
    expect(left()).toBe(2)
    expect(stampsRef.current.entries).toEqual([])
  })

  it('angebrochenes Schild ist nicht mehr umwandelbar', async () => {
    await stamp()
    expect(abwSplitBlocksTransfer(itemMetaRef.current)).toBe(true)
    itemMetaRef.current = meta({ ...emptied, krAbwSplitUsed: 1 })
    expect(await patchKrCyclePrimarySlotKind('hero-1', 'ang')).toBe(false)
  })

  it('neue Runde setzt die Teilparaden zurück', async () => {
    await stamp()
    resetAbwSplit(itemMetaRef.current)
    expect(left()).toBe(2)
  })
})

describe('Parade aufspalten: Einstellung', () => {
  const def = SHARED_HERO_SETTINGS.abwSplit

  it('ändern nur außerhalb der laufenden Runde', () => {
    expect(def.lockedWhile({ started: false })).toBe(false)
    expect(def.lockedWhile({ started: true, roundIntroPending: true })).toBe(false)
    expect(def.lockedWhile({ started: true, currentItemId: 'hero-1' })).toBe(true)
  })

  it('schreibt 2 oder 3, sonst aus', () => {
    const m = {}
    def.write(m, 3)
    expect(m).toEqual({ heroAbwSplit: 3 })
    def.write(m, 0)
    expect(m).toEqual({})
  })
})

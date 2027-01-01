// @vitest-environment happy-dom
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
import { buildHeroSettingsPanelHtml } from './heroSettingsPanelDom.js'

const emptied = {
  [KR_FIRST_SLOT_KIND]: 'uo',
  [KR_PRIMARY_VOID_BY_ABW_TRANSFER]: true,
}

describe('PA-Erschwernis auf dem Schild', () => {
  it('erlaubt 0 bis 9; leer oder ungültig ergibt Standard 4', () => {
    for (const n of [0, 1, 3, 5, 9]) expect(normalizePaPenalty(n)).toBe(n)
    expect(normalizePaPenalty('7')).toBe(7)
    expect(normalizePaPenalty(15)).toBe(9)
    expect(normalizePaPenalty(-1)).toBe(0)
    for (const raw of [undefined, '', 'x']) {
      expect(normalizePaPenalty(raw)).toBe(4)
    }
  })

  it('gilt nur für die leere Mutter mit gutgeschriebenem Schild', () => {
    expect(shieldPaPenaltyValue(emptied)).toBe(4)
    expect(shieldPaPenaltyValue({ ...emptied, [HERO_PA_PENALTY_AT_PA]: 2 })).toBe(2)
    expect(shieldPaPenaltyValue({ ...emptied, [HERO_PA_PENALTY_AT_PA]: 0 })).toBe(0)
    expect(
      shieldPaPenaltyValue({ [KR_FIRST_SLOT_KIND]: 'uo', [KR_LH_VOID_BY_TRANSFER]: true })
    ).toBe(4)
    expect(shieldPaPenaltyValue({ [KR_FIRST_SLOT_KIND]: 'uo' })).toBe(0)
    expect(shieldPaPenaltyValue({ ...emptied, [KR_FIRST_SLOT_KIND]: 'ang' })).toBe(0)
    expect(shieldPaPenaltyValue(undefined)).toBe(0)
  })

  it('SL-Fenster: freie Eingabe als letzte Zeile der Erschwernis-Gruppe', () => {
    const host = document.createElement('div')
    host.innerHTML = buildHeroSettingsPanelHtml()
    const input = host.querySelector('#kampf-hero-settings-pa-pen-atpa')
    expect(input.tagName).toBe('INPUT')
    const group = input.closest('.kset-group')
    expect(
      [...group.querySelectorAll('.kset-field__label')].map((l) => l.textContent)
    ).toEqual([
      'AT-Erschwernis bei Umwandlung',
      'Erschwernis für zusätzliche Attacke',
      'PA-Erschwernis bei Umwandlung',
    ])
  })
})

describe('PA-Erschwernis beim Umwandeln am Mutterobjekt', () => {
  beforeEach(() => {
    updateItems.mockClear()
  })

  const cycle = (kind) => patchKrCyclePrimarySlotKind('hero-1', kind)

  it.each(['ang', 'sra'])('%s → leer markiert, zurück entfernt', async (kind) => {
    itemMetaRef.current = {
      [KR_FIRST_SLOT_KIND]: kind,
      [KR_ANG]: 0,
      krSra: 0,
      [KR_ABW]: 1,
    }
    expect(await cycle('uo')).toBe(true)
    expect(shieldPaPenaltyValue(itemMetaRef.current)).toBe(4)
    expect(await cycle(kind)).toBe(true)
    expect(shieldPaPenaltyValue(itemMetaRef.current)).toBe(0)
  })

  it('verbrauchte Aktion → leer: kein Schild, keine Markierung', async () => {
    itemMetaRef.current = {
      [KR_FIRST_SLOT_KIND]: 'ang',
      [KR_ANG]: 1,
      [KR_ABW]: 1,
      [KR_LH_VOID_BY_TRANSFER]: true,
    }
    expect(await cycle('uo')).toBe(true)
    expect(itemMetaRef.current[KR_FIRST_SLOT_KIND]).toBe('uo')
    expect(shieldPaPenaltyValue(itemMetaRef.current)).toBe(0)
  })
})

describe('Stempel-Reihenfolge der Schilde', () => {
  beforeEach(() => {
    stampsRef.current = { anchorId: null, entries: [] }
    itemMetaRef.current = {
      ...emptied,
      krAbw: 2,
      krParadeExtra: 0,
      heroExtraParCount: 1,
    }
  })

  it('erst regulär, dann umgewandelt; Rückgängig stellt es wieder her', async () => {
    await patchKrStampParadeExtraFromCharge('hero-1', { paradeExtraSlot: 0 })
    expect(stampsRef.current.entries).toHaveLength(0)

    expect(await patchKrStampAbwFromCharge('hero-1')).toBe(true)
    expect(shieldPaPenaltyValue(itemMetaRef.current)).toBe(4)

    expect(await patchKrStampAbwFromCharge('hero-1')).toBe(true)
    expect(shieldPaPenaltyValue(itemMetaRef.current)).toBe(0)
    expect(itemMetaRef.current.krConvertedShieldSpent).toBe(1)

    await undoKrActionStamp(stampsRef.current.entries.at(-1).id)
    expect(shieldPaPenaltyValue(itemMetaRef.current)).toBe(4)
  })

  it('nach den regulären ist die Zusatzparade frei', async () => {
    await patchKrStampAbwFromCharge('hero-1')
    await patchKrStampParadeExtraFromCharge('hero-1', { paradeExtraSlot: 0 })
    expect(stampsRef.current.entries.some((e) => e.paradeExtra)).toBe(true)
    expect(shieldPaPenaltyValue(itemMetaRef.current)).toBe(4)
  })
})

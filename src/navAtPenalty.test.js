// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'

const combat = vi.hoisted(() => ({
  current: {
    started: true,
    round: 1,
    roundIntroPending: false,
    currentItemId: 'held',
    currentPhaseLinkId: null,
  },
}))
vi.mock('./combatRoom.js', async (importOriginal) => ({
  ...(await importOriginal()),
  getCombat: () => combat.current,
}))

import { HERO_EXPAND_BODY_NAV_SYNC } from './heroExMetaKeys.js'
import { effectiveDeltaForField, HERO_EX_MODS } from './heroExMods.js'
import { mountHeroExpandBlock } from './iniModMeta.js'
import { KR_ZAO_SLOTS } from './krMetaKeys.js'
import {
  HERO_AT_PENALTY_PA_AT,
  HERO_AT_PENALTY_ZAT,
  navAtPenaltyMod,
  readAtPenaltyPaAt,
  readAtPenaltyZat,
  withNavAtPenalty,
} from './navAtPenalty.js'

const manualAt = {
  id: 'manual',
  field: 'at',
  delta: -2,
  duration: 99,
  addedRound: 1,
  permanent: true,
}

function makeMeta(overrides = {}) {
  return {
    initiative: '14',
    heroExAt: '12',
    phases: {
      rowPanelOpen: true,
      links: [
        { id: 'zao', parentId: null, offset: 8 },
        { id: 'zat', parentId: null, offset: 4, heroExtra: 'ang' },
      ],
    },
    [KR_ZAO_SLOTS]: {
      zao: { kind: 'ang', marks: 1 },
      zat: { kind: 'ang', marks: 1 },
    },
    ...overrides,
  }
}

function navTo(linkId) {
  combat.current = { ...combat.current, currentPhaseLinkId: linkId }
}

const deltaAt = (meta) => navAtPenaltyMod(meta, 'held', combat.current)?.delta ?? 0

afterEach(() => {
  navTo(null)
  document.body.innerHTML = ''
})

describe('AT-Erschwernis Einstellungen', () => {
  it('nutzt Standardwerte 4 und 9', () => {
    expect(readAtPenaltyPaAt({})).toBe(4)
    expect(readAtPenaltyZat({})).toBe(9)
  })

  it('erlaubt 0 bis 9 und begrenzt Werte ausserhalb', () => {
    expect(readAtPenaltyPaAt({ [HERO_AT_PENALTY_PA_AT]: 0 })).toBe(0)
    expect(readAtPenaltyPaAt({ [HERO_AT_PENALTY_PA_AT]: 15 })).toBe(9)
    expect(readAtPenaltyZat({ [HERO_AT_PENALTY_ZAT]: -1 })).toBe(0)
  })
})

describe('navAtPenaltyMod', () => {
  it('gilt je nach Navigationsposition', () => {
    expect(deltaAt(makeMeta())).toBe(0)
    navTo('zao')
    expect(deltaAt(makeMeta())).toBe(-4)
    navTo('zat')
    expect(deltaAt(makeMeta())).toBe(-9)
  })

  it('bleibt nach dem Stempeln, nicht bei leerem Objekt, S.R.A. oder Wert 0', () => {
    navTo('zao')
    const slot = (s) => makeMeta({ [KR_ZAO_SLOTS]: { zao: s } })
    expect(deltaAt(slot({ kind: 'ang', marks: 0 }))).toBe(-4)
    expect(deltaAt(slot({ kind: 'uo', marks: 0, lodgedAbw: true }))).toBe(0)
    expect(deltaAt(slot({ kind: 'sra', marks: 1 }))).toBe(0)
    expect(deltaAt(makeMeta({ [HERO_AT_PENALTY_PA_AT]: 0 }))).toBe(0)
  })

  it('addiert sich zu vorhandenen Mods, ohne die Meta zu veraendern', () => {
    navTo('zao')
    const meta = makeMeta({ [HERO_EX_MODS]: [manualAt] })
    const shown = withNavAtPenalty(meta, 'held', combat.current)
    expect(effectiveDeltaForField(shown, 'at', 14, 1, 6)).toBe(-6)
    expect(meta[HERO_EX_MODS]).toEqual([manualAt])
  })
})

describe('Heldenblock', () => {
  it.each([true, false])('zeigt Summe und entfernt sie wieder (canEdit %s)', (canEdit) => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    navTo('zao')
    mountHeroExpandBlock(container, {
      itemId: 'held',
      meta: makeMeta({ [HERO_EX_MODS]: [manualAt] }),
      canEdit,
    })
    const badgeText = () =>
      [...container.querySelectorAll('.init-hero-ex__mod-badge__val')].map(
        (e) => e.textContent
      )
    const sync = container[HERO_EXPAND_BODY_NAV_SYNC]

    sync()
    expect(badgeText()).toContain('6')
    expect(container.textContent).toContain('PA→AT ↓4')

    navTo('zat')
    sync()
    expect(badgeText()).toContain('11')
    expect(container.textContent).toContain('z.AT ↓9')

    navTo(null)
    sync()
    expect(badgeText()).toContain('2')
    expect(container.textContent).not.toContain('z.AT ↓9')
  })
})

// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const combat = { started: true, round: 2, currentItemId: null }
const patchCombat = vi.fn(async (patch) => Object.assign(combat, patch))
const META = 'kampftakt.tracker/metadata'
let stamps = { anchorId: null, entries: [] }
let items = []
let steps = []
let roundResets = 0
let autoStamps = 0

vi.mock('./starChain.js', () => ({ rememberStarChains: async () => {} }))
vi.mock('@owlbear-rodeo/sdk', () => ({
  default: {
    player: { getRole: async () => 'GM' },
    scene: {
      items: {
        getItems: async () => structuredClone(items),
        updateItems: async (ids, fn) =>
          fn(items.filter((i) => ids.includes(i.id))),
      },
    },
  },
}))
vi.mock('./heroActionLabel.js', () => ({ scheduleTurnActionMapRefresh: () => {} }))
vi.mock('./combatRoom.js', () => ({
  beginCombatNavMutation: () => {},
  beginSuppressStampRedoClear: () => {},
  endCombatNavMutation: () => {},
  endSuppressStampRedoClear: () => {},
  getCombat: () => combat,
  getIniTieOrder: () => [],
  onCombatChange: () => () => {},
  patchCombat,
  patchCombatActionRedo: async () => {},
  RESET_ROUND_INTRO: { roundIntroPending: false },
}))
vi.mock('./listState.js', () => ({ getTrackedParticipantIds: () => ['a'] }))
vi.mock('./participants.js', () => ({
  TRACKER_ID: 'kampftakt.tracker',
  TRACKER_ITEM_META_KEY: 'kampftakt.tracker/metadata',
  collectSortedParticipants: () => [],
}))
vi.mock('./manualIniTieOverrides.js', () => ({
  getManualIniTieOverridePairs: () => new Set(),
}))
vi.mock('./combatAutoStamp.js', () => ({
  autoStampForCombatStep: async () => {
    autoStamps++
    return true
  },
}))
vi.mock('./navActivePhaseLink.js', () => ({ getNavStepsCache: () => steps }))
vi.mock('./lhEngine.js', () => ({ awaitLhLifecycleIdle: async () => {} }))
vi.mock('./longHandlung.js', () => ({ applyLhKrStartObjects: async () => {} }))
vi.mock('./phaseLinks.js', () => ({
  buildCombatTurnSteps: () => steps,
  clearEphemeralExtraIniRows: async () => {},
  combatPatchForStep: (s) => ({ currentItemId: s.id, currentPhaseLinkId: null }),
  findCombatStepIndex: (list, c) =>
    list.findIndex((s) => s.id === c.currentItemId),
  findCombatStepIndexLoose: () => -1,
  isStampableCombatStep: (s) => s?.kind === 'token',
  clearAllRootPhaseLinksInScene: async () => {},
  ROUND_END_STEP_ID: 'end',
  ROUND_START_STEP_ID: 'start',
}))
vi.mock('./krCounters.js', () => ({
  resetAllTrackerStateForCombatStart: async () => {},
  hasPrimaryActionStampAtCombatStep: () => false,
  resetAllKrCountersInScene: async () => {
    roundResets++
    for (const i of items) Object.assign(i.metadata[META], { krAbw: 0, krFreeAction: 0 })
    stamps = { anchorId: null, entries: [] }
  },
  undoKrActionStamp: async () => {},
}))

const { setupCombatControls } = await import('./combatControls.js')

const flush = () => new Promise((r) => setTimeout(r, 0))
const q = (sel) => document.querySelector(sel)

let api

beforeEach(async () => {
  combat.started = true
  patchCombat.mockClear()
  document.body.innerHTML = `
    <div data-combat-root>
      <button data-combat-toggle></button>
      <button data-combat-prev></button>
      <button data-combat-next></button>
      <span data-combat-kr hidden></span>
    </div>
  `
  api = await setupCombatControls(q('[data-combat-root]'))
})

afterEach(() => {
  api.cleanup()
  document.body.innerHTML = ''
})

describe('Kampf-Button in der Kopfzeile', () => {
  it('zeigt die Kampfrunde nur im laufenden Kampf, zwischen Runden die kommende', () => {
    const kr = q('[data-combat-kr]')
    expect(kr.textContent).toBe('KR 2')
    Object.assign(combat, { roundIntroPending: true, roundIntroPrevRound: 2 })
    api.refreshBar()
    expect(kr.textContent).toBe('KR 3')
    Object.assign(combat, { roundIntroPending: false, started: false })
    api.refreshBar()
    expect(kr.hidden).toBe(true)
    combat.started = true
  })

  it('zeigt je nach Zustand „Starten“ oder „Beenden“ mit Tooltip', () => {
    const btn = q('[data-combat-toggle]')
    expect(btn.textContent).toBe('Beenden')
    expect(btn.title).toBe('Kampfrunde beenden')
    combat.started = false
    api.refreshBar()
    expect(btn.textContent).toBe('Starten')
    expect(btn.title).toBe('Kampfrunde starten')
  })

  it('beendet den Kampf erst nach „Ja“', async () => {
    q('[data-combat-toggle]').click()
    expect(q('.kampf-confirm__text').textContent).toBe(
      'Möchten Sie den Kampf wirklich beenden?'
    )
    expect(patchCombat).not.toHaveBeenCalled()
    q('[data-confirm-yes]').click()
    await flush()
    await flush()
    expect(patchCombat).toHaveBeenCalledWith(
      expect.objectContaining({ started: false })
    )
    expect(q('.kampf-confirm-backdrop')).toBeNull()
  })

  it('lässt den Kampf bei „Nein“ und Escape laufen', async () => {
    q('[data-combat-toggle]').click()
    q('[data-confirm-no]').click()
    await flush()
    q('[data-combat-toggle]').click()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await flush()
    expect(q('.kampf-confirm-backdrop')).toBeNull()
    expect(patchCombat).not.toHaveBeenCalled()
  })
})

describe('Zurück ist reine Navigation', () => {
  const hero = () => items[0].metadata[META]
  const click = async (sel) => {
    q(sel).click()
    for (let i = 0; i < 10; i++) await flush()
    // In der App macht das der onCombatChange-Listener.
    api.refreshBar()
  }
  const next = () => click('[data-combat-next]')
  const prev = () => click('[data-combat-prev]')
  const spend = () => Object.assign(hero(), { krAbw: 1, krFreeAction: 1 })

  beforeEach(async () => {
    localStorage.clear()
    roundResets = 0
    autoStamps = 0
    items = [{ id: 'h', metadata: { [META]: { krAbw: 0, krFreeAction: 0 } } }]
    steps = [
      { kind: 'roundStart', id: 'start' },
      { kind: 'token', id: 'h' },
      { kind: 'roundEnd', id: 'end' },
    ]
    Object.assign(combat, { started: false, round: 1, currentItemId: null })
    api.refreshBar()
    await click('[data-combat-toggle]')
    expect(combat.currentItemId).toBe('start')
  })

  it('ändert keine Aktionen und stempelt beim erneuten Weiter nicht', async () => {
    await next()
    spend()
    await next()
    expect(autoStamps).toBe(1)
    await prev()
    await prev()
    expect(combat.currentItemId).toBe('start')
    expect(hero()).toEqual({ krAbw: 1, krFreeAction: 1 })
    await next()
    await next()
    expect(autoStamps).toBe(1)
    expect(hero()).toEqual({ krAbw: 1, krFreeAction: 1 })
  })

  it('füllt eine schon begonnene Runde nicht erneut auf', async () => {
    await next()
    await next()
    await next() // Rundenwechsel ankündigen
    await next() // neue Runde bestätigen
    expect(combat.round).toBe(2)
    expect(roundResets).toBe(1)
    spend()
    await prev()
    expect(combat).toMatchObject({ round: 1, currentItemId: 'end' })
    await next()
    await next()
    expect(combat).toMatchObject({ round: 2, currentItemId: 'start' })
    expect(roundResets).toBe(1)
    expect(hero()).toEqual({ krAbw: 1, krFreeAction: 1 })
  })
})

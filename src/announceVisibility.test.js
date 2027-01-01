import { describe, expect, it } from 'vitest'
import {
  hiddenAnnouncementOwners,
  withoutHiddenAnnouncementRows,
} from './announceVisibility.js'
import { ROUND_END_STEP_ID, ROUND_START_STEP_ID } from './combatStepIds.js'

const rows = [{ id: 'fast' }, { id: 'own' }, { id: 'slow' }]
const steps = [
  { kind: 'roundStart', id: ROUND_START_STEP_ID },
  ...rows.map((r) => ({ kind: 'token', id: r.id, sub: 'action' })),
  { kind: 'roundEnd', id: ROUND_END_STEP_ID },
]

function hidden(currentItemId, extra = {}, combatExtra = {}) {
  return [
    ...hiddenAnnouncementOwners({
      enabled: true,
      isGm: false,
      combat: { started: true, currentItemId, ...combatExtra },
      rows,
      steps,
      ownIds: new Set(['own']),
      ...extra,
    }),
  ]
}

describe('Verdeckte Ansage', () => {
  it('verdeckt nur Schnellere, bis sie an der Reihe sind', () => {
    expect(hidden(ROUND_START_STEP_ID)).toEqual(['fast'])
    expect(hidden('fast')).toEqual([])
    expect(hidden('slow')).toEqual([])
    expect(hidden(ROUND_END_STEP_ID)).toEqual([])
  })

  it('verdeckt zwischen zwei Runden erneut', () => {
    expect(
      hidden(ROUND_START_STEP_ID, {}, { roundIntroPending: true })
    ).toEqual(['fast'])
  })

  it('SL, ausgeschaltet oder ohne Kampf: nichts verdeckt', () => {
    expect(hidden(ROUND_START_STEP_ID, { isGm: true })).toEqual([])
    expect(hidden(ROUND_START_STEP_ID, { enabled: false })).toEqual([])
    expect(hidden(ROUND_START_STEP_ID, { combat: { started: false } })).toEqual([])
  })

  it('bei mehreren eigenen Helden zählt der schnellste', () => {
    const ownIds = new Set(['own', 'slow'])
    expect(hidden(ROUND_START_STEP_ID, { ownIds })).toEqual(['fast'])
  })

  it('ohne eigenen Helden sind alle noch nicht Erreichten verdeckt', () => {
    expect(hidden('fast', { ownIds: new Set() })).toEqual(['own', 'slow'])
  })

  it('entfernt Zusatzzeilen verdeckter Kämpfer, nicht deren Hauptzeile', () => {
    const merged = [
      { kind: 'token', row: { id: 'fast' } },
      { kind: 'phase', ownerId: 'fast' },
      { kind: 'lhDone', ownerId: 'fast' },
      { kind: 'phase', ownerId: 'own' },
    ]
    expect(withoutHiddenAnnouncementRows(merged, new Set(['fast']))).toEqual([
      merged[0],
      merged[3],
    ])
  })
})

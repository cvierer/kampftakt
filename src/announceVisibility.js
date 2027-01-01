/**
 * Verdeckte Ansage: Wer in der Liste über dem eigenen Helden steht, zeigt Aktion
 * und Reaktionsspeicher erst, wenn die Navigation ihn in dieser KR erreicht hat.
 * Reiner Sichtschutz in der Oberfläche; die Daten liegen weiter am Token.
 */
import { resolveActivePhaseLinkId } from './navActivePhaseLink.js'
import { findCombatStepIndexLoose } from './phaseLinks.js'

/**
 * @param {{
 *   enabled: boolean,
 *   isGm: boolean,
 *   combat: any,
 *   rows: { id: string }[],  Teilnehmer in Listenreihenfolge (höchste INI zuerst)
 *   steps: { kind: string, id?: string }[],
 *   ownIds: Set<string>,
 * }} params
 * @returns {Set<string>} Token-IDs, deren Ansage verdeckt ist
 */
export function hiddenAnnouncementOwners({
  enabled,
  isGm,
  combat,
  rows,
  steps,
  ownIds,
}) {
  const hidden = new Set()
  if (!enabled || isGm || !combat?.started) return hidden

  /* Bei mehreren eigenen Helden zählt der schnellste; ohne eigenen gelten alle. */
  const ownIndex = rows.findIndex((row) => ownIds.has(row.id))
  const above = ownIndex < 0 ? rows : rows.slice(0, ownIndex)

  /* Zwischen zwei Runden ist noch niemand erreicht. */
  const current = combat.roundIntroPending
    ? -1
    : findCombatStepIndexLoose(steps, {
        ...combat,
        currentPhaseLinkId: resolveActivePhaseLinkId(combat, steps),
      })

  for (const row of above) {
    if (ownIds.has(row.id)) continue
    const turn = steps.findIndex((s) => s.kind === 'token' && s.id === row.id)
    if (turn < 0 || turn > current) hidden.add(row.id)
  }
  return hidden
}

/**
 * 2.AO-, z.AT- und L.H.-Zeilen verdeckter Kämpfer entfallen.
 *
 * @template {{ kind: string, ownerId?: string }} T
 * @param {T[]} merged
 * @param {Set<string>} hidden
 * @returns {T[]}
 */
export function withoutHiddenAnnouncementRows(merged, hidden) {
  if (!hidden.size) return merged
  return merged.filter(
    (e) => !((e.kind === 'phase' || e.kind === 'lhDone') && hidden.has(e.ownerId))
  )
}

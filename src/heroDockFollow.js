/**
 * Welcher Held soll oben angedockt sein? Reine Auswahlregeln ohne DOM.
 * `rows` sind die Listen-Teilnehmer, absteigend nach INI sortiert.
 */
import { ROUND_END_STEP_ID, ROUND_START_STEP_ID } from './combatStepIds.js'

/**
 * Höchste INI.
 *
 * @param {{ id: string }[]} rows
 * @returns {string | null}
 */
export function firstIniHeroId(rows) {
  return rows[0]?.id ?? null
}

/**
 * Meister: Held zur aktuellen Navigationsposition.
 *
 * @param {any} combat
 * @param {{ id: string }[]} rows
 * @returns {string | null} `null` = Anzeige unverändert lassen
 */
export function navHeroId(combat, rows) {
  if (!combat?.started) return null
  const id = combat.currentItemId
  if (
    combat.roundIntroPending ||
    id === ROUND_START_STEP_ID ||
    id === ROUND_END_STEP_ID
  ) {
    return firstIniHeroId(rows)
  }
  return rows.some((row) => row.id === id) ? id : null
}

/** @param {any} combat */
export function navPositionKey(combat) {
  if (!combat?.started) return ''
  return [
    combat.round,
    Boolean(combat.roundIntroPending),
    combat.currentItemId,
    combat.currentPhaseLinkId ?? '',
  ].join('|')
}

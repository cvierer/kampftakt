/**
 * Zusatzaktionen (z.AT, Zusatzparade) gibt es nur zusätzlich zu einer regulären
 * Angriffs- oder Abwehraktion, nicht in Runden, in denen beide Aktionen für
 * längerfristige Handlungen genutzt werden.
 */
import { KR_LH_NO_ACTION_LEFT, KR_LH_SECOND_ACTION_LEFT } from './krMetaKeys.js'
import { readEffectiveZaoSlotKind, readZaoSlots } from './krZaoSlots.js'
import { isHeroAtLhMotherEndInRound, isLhActive } from './lhMeta.js'
import { normalizePhases } from './phaseLinks.js'

/** Nach der L.H. an der 1. Aktion: steht am 2.AO ein Stern und kein Schwert? */
function secondActionIsLongAction(meta) {
  const slots = readZaoSlots(meta)
  const kinds = normalizePhases(meta.phases)
    .links.filter((l) => l.parentId === null && !l.heroExtra && l.lhEnd !== true)
    .map((l) => slots[l.id])
    .filter(Boolean)
    .map(readEffectiveZaoSlotKind)
  return !kinds.includes('ang') && kinds.some((k) => k === 'sra' || k === 'lh')
}

/**
 * @param {Record<string, unknown> | undefined} meta
 * @param {number | null | undefined} combatRound
 */
export function extraActionAllowed(meta, combatRound) {
  if (!meta) return true
  if (meta[KR_LH_NO_ACTION_LEFT]) return false
  /* Laufende L.H.: nur wenn sie mit der 1. Aktion dieser Runde endet. */
  if (isLhActive(meta)) {
    if (!isHeroAtLhMotherEndInRound(meta, combatRound)) return false
  } else if (!meta[KR_LH_SECOND_ACTION_LEFT]) {
    return true
  }
  return !secondActionIsLongAction(meta)
}

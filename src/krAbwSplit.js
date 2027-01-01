/**
 * Parade aufspalten (mehrere Teilparaden): Das reguläre Schild trägt 2 oder
 * 3 Teilparaden. `KR_ABW` wird erst mit der letzten Teilparade verbraucht.
 * Nie auf dem umgewandelten Schild, nie zusammen mit der Zusatzparade.
 */
import { effectiveHeroPoolSplit } from './krActionPool.js'
import { readHeroExtraParCount } from './krCounterRead.js'
import { marksFromChargeValue, normalizeKrDigit } from './krDigit.js'
import { KR_ABW } from './krMetaKeys.js'
import { regularShieldCount } from './shieldPaPenalty.js'

/** Einstellung: 2 oder 3, fehlt = aus. */
export const HERO_ABW_SPLIT = 'heroAbwSplit'
/** In dieser KR genutzte Teilparaden. */
export const KR_ABW_SPLIT_USED = 'krAbwSplitUsed'
/** 1: das aufgespaltene Schild ist vollständig verbraucht. */
export const KR_ABW_SPLIT_SPENT = 'krAbwSplitSpent'

/** @returns {0 | 2 | 3} gespeicherte Einstellung */
export function readAbwSplitSetting(meta) {
  const n = Number(meta?.[HERO_ABW_SPLIT])
  return n === 2 || n === 3 ? n : 0
}

export function readAbwSplitUsed(meta) {
  return Math.max(0, Math.floor(Number(meta?.[KR_ABW_SPLIT_USED])) || 0)
}

/** Wirksame Teilung; die Zusatzparade hat Vorrang. */
function activeSplit(meta) {
  return readHeroExtraParCount(meta) > 0 ? 0 : readAbwSplitSetting(meta)
}

/** @returns {number} verbleibende Teilparaden; 0 = kein aufgespaltenes Schild */
export function abwSplitRemaining(meta) {
  const parts = activeSplit(meta)
  if (!parts || meta[KR_ABW_SPLIT_SPENT]) return 0
  if (effectiveHeroPoolSplit(meta).abw < 1) return 0
  if (regularShieldCount(meta) < 1) return 0
  return Math.max(1, parts - readAbwSplitUsed(meta))
}

/** Ein angebrochenes Schild lässt sich nicht mehr in eine Aktion umwandeln. */
export function abwSplitBlocksTransfer(meta) {
  if (!activeSplit(meta) || meta[KR_ABW_SPLIT_SPENT]) return false
  if (readAbwSplitUsed(meta) < 1) return false
  return marksFromChargeValue(normalizeKrDigit(meta[KR_ABW])) <= 1
}

/** Neue Kampfrunde bzw. Kampfstart. */
export function resetAbwSplit(m) {
  delete m[KR_ABW_SPLIT_USED]
  delete m[KR_ABW_SPLIT_SPENT]
}

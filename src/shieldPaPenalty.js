/**
 * PA-Erschwernis eines Schilds, das durch Leeren der Mutter-Aktion entstanden
 * ist (Schwert/S.R.A./L.H. → leer). Reine Anzeige: Pfeil auf dem Schild, Wert als
 * Anzeige-Mod im Heldenblock (navAtPenalty.js). Nichts wird gespeichert.
 */
import { marksFromChargeValue, normalizeKrDigit } from './krDigit.js'
import {
  KR_ABW,
  KR_CONVERTED_SHIELD_SPENT,
  KR_LH_SECOND_ACTION_LEFT,
  KR_LH_VOID_BY_TRANSFER,
  KR_PRIMARY_VOID_BY_ABW_TRANSFER,
} from './krMetaKeys.js'
import { readKrFirstSlotKind } from './krPrimaryField.js'

export const HERO_PA_PENALTY_AT_PA = 'heroPaPenaltyAtPa'
export const DEFAULT_PA_PENALTY_AT_PA = 4
export const MAX_PA_PENALTY = 9

/**
 * @param {unknown} raw
 * @returns {number} 0…9; leer/ungültig → Standard 4
 */
export function normalizePaPenalty(raw) {
  const t = String(raw ?? '').trim().replace(',', '.')
  if (t === '') return DEFAULT_PA_PENALTY_AT_PA
  const n = Math.floor(Number(t))
  if (!Number.isFinite(n)) return DEFAULT_PA_PENALTY_AT_PA
  return Math.max(0, Math.min(MAX_PA_PENALTY, n))
}

export function readPaPenaltyAtPa(meta) {
  return normalizePaPenalty(meta?.[HERO_PA_PENALTY_AT_PA])
}

/**
 * @param {Record<string, unknown> | undefined} meta
 * @returns {number} anzuzeigende Erschwernis; 0 = keine Markierung
 */
export function shieldPaPenaltyValue(meta) {
  return hasConvertedShield(meta) || meta?.[KR_LH_SECOND_ACTION_LEFT]
    ? readPaPenaltyAtPa(meta)
    : 0
}

/**
 * Gibt es noch ein ungestempeltes Schild aus dem geleerten Mutterobjekt?
 * Gilt auch bei Erschwernis 0 (Stempel-Reihenfolge).
 *
 * @param {Record<string, unknown> | undefined} meta
 */
export function hasConvertedShield(meta) {
  if (!meta || typeof meta !== 'object') return false
  if (meta[KR_CONVERTED_SHIELD_SPENT]) return false
  if (readKrFirstSlotKind(meta) !== 'uo') return false
  /* Ohne Kennzeichen wurde beim Leeren kein Schild gutgeschrieben. */
  return Boolean(
    meta[KR_PRIMARY_VOID_BY_ABW_TRANSFER] || meta[KR_LH_VOID_BY_TRANSFER]
  )
}

/**
 * Blaue Schilde ohne das umgewandelte. Solange welche da sind, sind das
 * umgewandelte und die Zusatzparade gesperrt.
 *
 * @param {Record<string, unknown> | undefined} meta
 */
export function regularShieldCount(meta) {
  const marks = marksFromChargeValue(normalizeKrDigit(meta?.[KR_ABW]))
  return Math.max(0, marks - (hasConvertedShield(meta) ? 1 : 0))
}

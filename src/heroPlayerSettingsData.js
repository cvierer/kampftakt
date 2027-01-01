/**
 * Datenschicht der Spieler-Einstellungen am eigenen Helden (ohne OBR/Oberfläche).
 * Beide Freigaben gelten ohne gespeicherten Wert als erlaubt; nur ein `false`
 * wird am Token abgelegt. Keine Vorlagenwerte.
 */
import { readHeroActionPoolPair } from './krActionPool.js'
import { normalizePhases } from './phaseLinks.js'

/** SL: Darf der Besitzer die Aktions-Einstellungen seines Helden ändern? */
export const HERO_PLAYER_SETTINGS_ALLOWED = 'heroPlayerSettingsAllowed'
/** Parade in Attacke umwandeln (Schwert am regulären 2.AO). */
export const HERO_PA_AT_ALLOWED = 'heroPaAtAllowed'

/** Auswahlwerte für Spieler; die SL darf frei 0…9 eintragen. */
export const PLAYER_ZAT_PENALTY_OPTIONS = Object.freeze([0, 3, 6, 9])
export const PLAYER_PA_AT_PENALTY_OPTIONS = Object.freeze([0, 2, 4, 8])

export const PLAYER_UNFAEHIG_OPTIONS = Object.freeze([0, 5])

export function readPlayerSettingsAllowed(meta) {
  return meta?.[HERO_PLAYER_SETTINGS_ALLOWED] !== false
}

export function readPaAtAllowed(meta) {
  return meta?.[HERO_PA_AT_ALLOWED] !== false
}

/**
 * @param {Record<string, unknown>} m Token-Meta (Mutationsziel)
 * @param {string} key
 * @param {boolean} allowed
 */
export function writeHeroPermission(m, key, allowed) {
  if (allowed) delete m[key]
  else m[key] = false
}

/**
 * Ist das Schwert an diesem 2.AO wegen abgeschaltetem PA→AT gesperrt?
 * z.AT und L.H.-Ende sind keine umgewandelte Parade.
 *
 * @param {Record<string, unknown> | undefined} meta
 * @param {string | null | undefined} linkId Phasen-Link der Zeile (Mutter: leer)
 */
export function isPaAtSwordBlocked(meta, linkId) {
  if (!linkId || readPaAtAllowed(meta)) return false
  /* Ab 2 Aktionsladungen ist das Schwert am 2.AO eine reguläre Attacke. */
  if (readHeroActionPoolPair(meta).ang >= 2) return false
  const link = normalizePhases(meta?.phases).links.find((l) => l.id === linkId)
  return !link?.heroExtra && link?.lhEnd !== true
}

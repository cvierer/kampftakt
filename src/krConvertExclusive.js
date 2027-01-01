/**
 * Umwandeln geht je Kampfrunde nur in eine Richtung: Ist die Mutter-Aktion zur
 * Parade geworden, bleibt das reguläre 2.AO leer, und umgekehrt. Zurückstellen
 * geht immer.
 */
import {
  KR_LH_VOID_BY_TRANSFER,
  KR_PRIMARY_VOID_BY_ABW_TRANSFER,
} from './krMetaKeys.js'
import { readKrFirstSlotKind } from './krPrimaryField.js'
import { readZaoSlots } from './krZaoSlots.js'
import { normalizePhases } from './phaseLinks.js'

export const MOTHER_EMPTY_BLOCKED_HINT =
  'Leeren gesperrt: Am 2.AO liegt schon eine umgewandelte Aktion. Dort zuerst wieder auf leer stellen.'
export const ZAO_FILL_BLOCKED_HINT =
  'Füllen gesperrt: Die obere Aktion ist schon zur Parade umgewandelt. Dort zuerst zurückstellen.'

const isRegularRoot = (l) => l.parentId === null && !l.heroExtra && l.lhEnd !== true

/** Wurde beim Leeren der Mutter-Aktion ein Schild gutgeschrieben? */
export function motherConvertedToParry(meta) {
  return (
    Boolean(meta) &&
    readKrFirstSlotKind(meta) === 'uo' &&
    Boolean(meta[KR_PRIMARY_VOID_BY_ABW_TRANSFER] || meta[KR_LH_VOID_BY_TRANSFER])
  )
}

/** Liegt in einem regulären 2.AO eine Aktion (auch schon ausgeführt)? */
export function secondActionFilled(meta) {
  const slots = readZaoSlots(meta)
  return normalizePhases(meta?.phases).links.some((l) => {
    const slot = isRegularRoot(l) ? slots[l.id] : null
    return Boolean(slot && slot.kind !== 'uo' && !slot.lodgedAbw)
  })
}

/**
 * @param {Record<string, unknown> | undefined} meta
 * @param {string | null | undefined} linkId Phasen-Link der Zeile (Mutter: leer)
 * @param {string} kind aktuell angezeigte Aktionsart der Zeile
 * @returns {string} Hinweistext, wenn Umwandeln hier gesperrt ist, sonst ''
 */
export function convertBlockedHint(meta, linkId, kind) {
  if (!linkId) {
    return kind !== 'uo' && secondActionFilled(meta) ? MOTHER_EMPTY_BLOCKED_HINT : ''
  }
  const link = normalizePhases(meta?.phases).links.find((l) => l.id === linkId)
  return kind === 'uo' && link && isRegularRoot(link) && motherConvertedToParry(meta)
    ? ZAO_FILL_BLOCKED_HINT
    : ''
}

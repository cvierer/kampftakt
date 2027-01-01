/**
 * AT-Erschwernis der aktuellen Navigationsposition (PA→AT am 2.AO bzw. z.AT)
 * und PA-Erschwernis, solange nur noch das erschwerte Schild übrig ist.
 * Reine Anzeige-Automods: wird zu den vorhandenen Mods addiert und nie am
 * Token gespeichert.
 */
import { HERO_EX_MODS } from './heroExMods.js'
import { readZaoSlot, readEffectiveZaoSlotKind } from './krZaoSlots.js'
import {
  KR_ABW,
  KR_LH_SECOND_ACTION_LEFT,
  KR_ZAO_SLOTS,
} from './krMetaKeys.js'
import { readKrParadeExtraSlots } from './krCounterRead.js'
import { marksFromChargeValue, normalizeKrDigit } from './krDigit.js'
import { extraActionAllowed } from './extraActionGate.js'
import { lhBlocksDefense } from './lhMeta.js'
import {
  HERO_PA_PENALTY_AT_PA,
  regularShieldCount,
  shieldPaPenaltyValue,
} from './shieldPaPenalty.js'
import { getNavStepsCache, resolveActivePhaseLinkId } from './navActivePhaseLink.js'
import { normalizePhases } from './phaseLinks.js'

export const HERO_AT_PENALTY_PA_AT = 'heroAtPenaltyPaAt'
export const HERO_AT_PENALTY_ZAT = 'heroAtPenaltyZat'
export const DEFAULT_AT_PENALTY_PA_AT = 4
export const DEFAULT_AT_PENALTY_ZAT = 9
export const MAX_AT_PENALTY = 9

export const NAV_AT_BUNDLE_PREFIX = 'auto-nav-at-'

/**
 * @param {unknown} raw
 * @param {number} fallback
 * @returns {number} 0…9; leer/ungültig → `fallback`
 */
export function normalizeAtPenalty(raw, fallback) {
  const t = String(raw ?? '').trim().replace(',', '.')
  if (t === '') return fallback
  const n = Math.floor(Number(t))
  if (!Number.isFinite(n)) return fallback
  return Math.max(0, Math.min(MAX_AT_PENALTY, n))
}

export function readAtPenaltyPaAt(meta) {
  return normalizeAtPenalty(meta?.[HERO_AT_PENALTY_PA_AT], DEFAULT_AT_PENALTY_PA_AT)
}

export function readAtPenaltyZat(meta) {
  return normalizeAtPenalty(meta?.[HERO_AT_PENALTY_ZAT], DEFAULT_AT_PENALTY_ZAT)
}

/**
 * Markierung am Schwert eines 2.AO (umgewandelte PA→AT) oder einer z.AT,
 * unabhängig von der Navigation. L.H.-Ende bekommt keine.
 *
 * @param {Record<string, unknown> | undefined} meta
 * @param {string | null | undefined} linkId Phasen-Link der Zeile (Mutter: leer)
 * @param {string} kind angezeigte Aktionsart der Zeile
 * @returns {number} 0 = keine Markierung
 */
export function zaoSwordPenaltyValue(meta, linkId, kind) {
  if (!meta || !linkId || kind !== 'ang') return 0
  const link = normalizePhases(meta.phases).links.find((l) => l.id === linkId)
  if (!link || link.lhEnd === true) return 0
  if (link.heroExtra === 'ang') return readAtPenaltyZat(meta)
  return link.heroExtra ? 0 : readAtPenaltyPaAt(meta)
}

/** @param {{ bundleId?: unknown } | null | undefined} mod */
export function isNavAtPenaltyMod(mod) {
  return String(mod?.bundleId ?? '').startsWith(NAV_AT_BUNDLE_PREFIX)
}

/**
 * @param {Record<string, unknown> | undefined} meta
 * @param {string} itemId
 * @param {any} combat
 * @returns {Record<string, unknown> | null}
 */
export function navAtPenaltyMod(meta, itemId, combat) {
  if (!meta || !combat?.started || combat.roundIntroPending) return null
  if (combat.currentItemId !== itemId) return null
  const linkId = resolveActivePhaseLinkId(combat, getNavStepsCache())
  if (!linkId) return null
  const link = normalizePhases(meta.phases).links.find((l) => l.id === linkId)
  if (!link || link.lhEnd === true) return null

  let kind
  let value
  if (link.heroExtra === 'ang') {
    kind = 'zat'
    value = readAtPenaltyZat(meta)
  } else {
    /* Reguläres 2.AO startet leer — ein Schwert darin ist umgewandelt. */
    const slot = readZaoSlot(meta, linkId)
    if (link.heroExtra || !slot || readEffectiveZaoSlotKind(slot) !== 'ang') {
      return null
    }
    kind = 'paat'
    value = readAtPenaltyPaAt(meta)
  }
  if (value <= 0) return null

  const name = kind === 'zat' ? 'z.AT' : 'PA→AT'
  return penaltyMod(kind, `${name} ↓${value}`, 'at', value, combat)
}

function penaltyMod(kind, label, field, value, combat) {
  return {
    id: `${NAV_AT_BUNDLE_PREFIX}${kind}`,
    bundleId: `${NAV_AT_BUNDLE_PREFIX}${kind}`,
    label,
    field,
    delta: -value,
    duration: 99,
    addedRound: Math.max(1, Math.floor(Number(combat.round)) || 1),
    addedNavIni: null,
    permanent: true,
    accrual: 'none',
  }
}

/**
 * PA-Mod, sobald die nächste Parade nur noch die erschwerte sein kann. Gilt
 * unabhängig vom Zug, denn pariert wird auch in fremden Zügen.
 *
 * @param {Record<string, unknown> | undefined} meta
 * @param {any} combat
 * @returns {Record<string, unknown> | null}
 */
export function shieldPaPenaltyMod(meta, combat) {
  if (!meta || !combat?.started || combat.roundIntroPending) return null
  const value = shieldPaPenaltyValue(meta)
  if (value <= 0 || lhBlocksDefense(meta)) return null
  if (marksFromChargeValue(normalizeKrDigit(meta[KR_ABW])) < 1) return null
  /* Nach einer L.H. ist die übrige Aktion selbst die erschwerte. */
  if (!meta[KR_LH_SECOND_ACTION_LEFT] && regularShieldCount(meta) > 0) {
    return null
  }
  const paradeLoaded =
    meta.krExtraChoiceUsed !== 'ang' &&
    readKrParadeExtraSlots(meta).includes(0)
  if (paradeLoaded && extraActionAllowed(meta, combat.round)) return null
  return penaltyMod('pa', `PA \u2193${value}`, 'pa', value, combat)
}

/** Alle aktuell geltenden Anzeige-Mods; PA nur für SL und Besitzer. */
function penaltyMods(meta, itemId, combat, canEdit) {
  return [
    navAtPenaltyMod(meta, itemId, combat),
    canEdit ? shieldPaPenaltyMod(meta, combat) : null,
  ].filter(Boolean)
}

/**
 * Meta-Kopie für die Anzeige: vorhandene Mods plus Erschwernisse.
 *
 * @param {Record<string, unknown> | undefined} meta
 * @param {string} itemId
 * @param {any} combat
 */
export function withNavAtPenalty(meta, itemId, combat, canEdit = false) {
  if (!meta) return meta
  const stored = Array.isArray(meta[HERO_EX_MODS]) ? meta[HERO_EX_MODS] : []
  const base = stored.filter((m) => !isNavAtPenaltyMod(m))
  const mods = penaltyMods(meta, itemId, combat, canEdit)
  if (!mods.length && base.length === stored.length) return meta
  return { ...meta, [HERO_EX_MODS]: [...base, ...mods] }
}

/** Kurzsignatur, um unnötiges Neuzeichnen zu vermeiden. */
export function navAtPenaltySignature(meta, itemId, combat, canEdit = false) {
  return penaltyMods(meta, itemId, combat, canEdit)
    .map((mod) => `${mod.bundleId}:${mod.delta}`)
    .join('|')
}

/**
 * Übernimmt nur die für die Erschwernis relevanten Felder aus frischer Meta.
 *
 * @param {Record<string, unknown>} meta
 * @param {Record<string, unknown>} fresh
 */
export function mergeNavAtPenaltySource(meta, fresh) {
  const out = { ...meta }
  const keys = new Set([
    'phases',
    HERO_AT_PENALTY_PA_AT,
    HERO_AT_PENALTY_ZAT,
    HERO_PA_PENALTY_AT_PA,
    'heroExtraParCount',
    /* Kampfrunden-Stand: Ladungen, Slots und L.H. */
    ...Object.keys({ ...meta, ...fresh }).filter((k) => /^(kr|lh)[A-Z]/.test(k)),
  ])
  for (const key of keys) {
    if (fresh[key] === undefined) delete out[key]
    else out[key] = fresh[key]
  }
  return out
}

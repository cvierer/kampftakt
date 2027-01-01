/**
 * AT-Erschwernis der aktuellen Navigationsposition (PA→AT am 2.AO bzw. z.AT).
 * Reiner Anzeige-Automod: wird zu den vorhandenen Mods addiert und nie am
 * Token gespeichert.
 */
import { HERO_EX_MODS } from './heroExMods.js'
import { readZaoSlot, readEffectiveZaoSlotKind } from './krZaoSlots.js'
import { KR_ZAO_SLOTS } from './krMetaKeys.js'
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

  return {
    id: `${NAV_AT_BUNDLE_PREFIX}${kind}`,
    bundleId: `${NAV_AT_BUNDLE_PREFIX}${kind}`,
    label: `${kind === 'zat' ? 'z.AT' : 'PA→AT'} ↓${value}`,
    field: 'at',
    delta: -value,
    duration: 99,
    addedRound: Math.max(1, Math.floor(Number(combat.round)) || 1),
    addedNavIni: null,
    permanent: true,
    accrual: 'none',
  }
}

/**
 * Meta-Kopie für die Anzeige: vorhandene Mods plus Navigations-Erschwernis.
 *
 * @param {Record<string, unknown> | undefined} meta
 * @param {string} itemId
 * @param {any} combat
 */
export function withNavAtPenalty(meta, itemId, combat) {
  if (!meta) return meta
  const stored = Array.isArray(meta[HERO_EX_MODS]) ? meta[HERO_EX_MODS] : []
  const base = stored.filter((m) => !isNavAtPenaltyMod(m))
  const mod = navAtPenaltyMod(meta, itemId, combat)
  if (!mod && base.length === stored.length) return meta
  return { ...meta, [HERO_EX_MODS]: mod ? [...base, mod] : base }
}

/** Kurzsignatur, um unnötiges Neuzeichnen zu vermeiden. */
export function navAtPenaltySignature(meta, itemId, combat) {
  const mod = navAtPenaltyMod(meta, itemId, combat)
  return mod ? `${mod.bundleId}:${mod.delta}` : ''
}

/**
 * Übernimmt nur die für die Erschwernis relevanten Felder aus frischer Meta.
 *
 * @param {Record<string, unknown>} meta
 * @param {Record<string, unknown>} fresh
 */
export function mergeNavAtPenaltySource(meta, fresh) {
  const out = { ...meta }
  for (const key of [
    'phases',
    KR_ZAO_SLOTS,
    HERO_AT_PENALTY_PA_AT,
    HERO_AT_PENALTY_ZAT,
  ]) {
    if (fresh[key] === undefined) delete out[key]
    else out[key] = fresh[key]
  }
  return out
}

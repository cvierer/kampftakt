export const HERO_DIST_RING_VISIBLE = 'heroDistRingVisible'

/** @typedef {{ X: boolean, m1: boolean, m2: boolean, sp: boolean }} DistRingVisiblePrefs */

/* `X` = benutzerdefinierte Distanz (Wert in `heroDistClassXSchritt`). */
const CLASS_CODES = ['X']
const MOVEMENT_CODES = ['m1', 'm2', 'sp']

/** @returns {DistRingVisiblePrefs} */
export function defaultDistRingVisible() {
  return { X: false, m1: true, m2: true, sp: true }
}

/** @param {unknown} raw */
function boolPref(raw, fallback) {
  return typeof raw === 'boolean' ? raw : fallback
}

/**
 * @param {Record<string, unknown> | undefined | null} meta
 * @returns {DistRingVisiblePrefs}
 */
export function readDistRingVisible(meta) {
  const def = defaultDistRingVisible()
  const raw = meta?.[HERO_DIST_RING_VISIBLE]
  if (!raw || typeof raw !== 'object') return { ...def }
  const o = /** @type {Record<string, unknown>} */ (raw)
  return {
    X: boolPref(o.X, def.X),
    m1: boolPref(o.m1, def.m1),
    m2: boolPref(o.m2, def.m2),
    sp: boolPref(o.sp, def.sp),
  }
}

/**
 * @param {Record<string, unknown>} meta
 * @param {DistRingVisiblePrefs} prefs
 */
export function writeDistRingVisible(meta, prefs) {
  const n = readDistRingVisible(prefs ? { [HERO_DIST_RING_VISIBLE]: prefs } : undefined)
  meta[HERO_DIST_RING_VISIBLE] = { ...n }
}

/**
 * @param {DistRingVisiblePrefs | undefined | null} prefs
 * @param {string} code
 */
export function isClassRingVisible(prefs, code) {
  const p = prefs ?? defaultDistRingVisible()
  return Boolean(/** @type {Record<string, boolean>} */ (p)[code])
}

/**
 * @param {DistRingVisiblePrefs | undefined | null} prefs
 * @param {string} code
 */
export function isMovementRingVisible(prefs, code) {
  const p = prefs ?? defaultDistRingVisible()
  return Boolean(/** @type {Record<string, boolean>} */ (p)[code])
}

/**
 * Kein Karten-Ring-Typ aktiv (Dist-Kästchen zeigt Zielscheibe).
 * @param {DistRingVisiblePrefs | undefined | null} prefs
 * @param {number | null | undefined} [classXSchritt]
 * @param {boolean} [hasProfileRings]
 */
export function isDistMapRingsInactive(
  prefs,
  classXSchritt = null,
  hasProfileRings = false
) {
  const p = prefs ?? defaultDistRingVisible()
  for (const code of CLASS_CODES) {
    if (!isClassRingVisible(p, code)) continue
    if (code === 'X') {
      if (classXSchritt != null && classXSchritt > 0) return false
      continue
    }
    return false
  }
  for (const code of MOVEMENT_CODES) {
    if (isMovementRingVisible(p, code)) return false
  }
  if (hasProfileRings) return false
  return true
}

export { CLASS_CODES, MOVEMENT_CODES }

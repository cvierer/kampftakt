/**
 * Helden-Mods im Kampfverlauf: Blutung als echte LE-Buchung, Neuberechnung der
 * Automatik-Pakete beim Weiterschalten, Aufräumen bei Kampfstart und -ende.
 */
import OBR from '@owlbear-rodeo/sdk'
import { isGmSync } from './editAccess.js'
import {
  patchHeroExModsWithAutoBundles,
  snapshotFromTrackerMeta,
  updateLastSafeLeIfSafe,
} from './heroAutoMods.js'
import { HERO_EX_LE, HERO_EX_REV } from './heroExMetaKeys.js'
import { HERO_EX_MODS, INI_BALANCE_BUNDLE_ID, readHeroExMods } from './heroExMods.js'
import { TRACKER_ITEM_META_KEY, ZONE_ENTRY_KEY } from './participants.js'

/** Letzte Kampfrunde, für die der Blutverlust gebucht wurde. */
export const HERO_EX_BLEED_ROUND = 'heroExBleedRound'

/** Alles an den Paketen, was eine Neuberechnung inhaltlich ändern kann. */
function modsSignature(m) {
  const mods = readHeroExMods(m)
    .map((x) => [x.bundleId, x.field, x.delta, x.label, x.accrual].join('|'))
    .sort()
  return JSON.stringify([mods, m.heroExAutoSuppressed ?? null])
}

/**
 * Zieht in jeder neuen Kampfrunde einmal 1 LE ab.
 * @returns {boolean} true wenn gebucht wurde
 */
function bookBleeding(m, round) {
  const bleed = readHeroExMods(m).find((x) => x.bundleId === 'auto-blutend')
  if (!bleed) return false
  const booked = Math.max(Number(m[HERO_EX_BLEED_ROUND]) || 0, bleed.addedRound)
  const le = Number.parseInt(String(m[HERO_EX_LE] ?? '').trim(), 10)
  if (round <= booked || !Number.isFinite(le)) return false
  m[HERO_EX_LE] = String(le - 1)
  m[HERO_EX_BLEED_ROUND] = round
  /* Offene Heldenblöcke übernehmen die neue LE, statt die alte zurückzuschreiben. */
  m[HERO_EX_REV] = (Number(m[HERO_EX_REV]) || 0) + 1
  return true
}

/**
 * @param {Record<string, unknown>} m Tracker-Meta (mutiert)
 * @returns {boolean} true wenn sich etwas geändert hat
 */
export function advanceHeroModsInMeta(m, ctx) {
  const before = modsSignature(m)
  const booked = bookBleeding(m, ctx.round)
  patchHeroExModsWithAutoBundles(m, snapshotFromTrackerMeta(m), ctx)
  updateLastSafeLeIfSafe(m)
  return booked || modsSignature(m) !== before
}

/**
 * Nach dem Weiterschalten (nur Meister). Schreibt nur Helden mit Änderungen.
 *
 * @param {any[]} items Stand vor dem Aufräumen abgelaufener Mods
 * @param {{ round: number, navIni: number }} ctx
 * @returns {Promise<boolean>}
 */
export async function advanceHeroModsAfterNav(items, ctx) {
  if (!isGmSync() || !(ctx.round >= 1)) return false
  const candidates = new Set(
    items
      .filter((i) => readHeroExMods(i.metadata?.[TRACKER_ITEM_META_KEY]).length > 0)
      .map((i) => i.id)
  )
  if (candidates.size === 0) return false
  const current = await OBR.scene.items.getItems([...candidates])
  const ids = current
    .filter((i) => {
      const m = i.metadata?.[TRACKER_ITEM_META_KEY]
      return m && advanceHeroModsInMeta({ ...m }, ctx)
    })
    .map((i) => i.id)
  if (ids.length === 0) return false
  await OBR.scene.items.updateItems(ids, (drafts) => {
    for (const d of drafts) {
      const m = d.metadata[TRACKER_ITEM_META_KEY]
      if (m) advanceHeroModsInMeta(m, ctx)
    }
  })
  return true
}

/**
 * Mods auf einen neuen Kampf umstellen: Zählung ab Runde 1; am Kampfende
 * entfallen befristete Mods samt gekoppelten Ableitungen und der INI-Ausgleich.
 *
 * @param {Record<string, unknown>} m Tracker-Meta (mutiert)
 */
export function resetHeroModsInMeta(m, { removeTimed }) {
  delete m[HERO_EX_BLEED_ROUND]
  /* Zonenmods zählen neu ab dem nächsten Abgleich. */
  delete m[ZONE_ENTRY_KEY]
  const mods = readHeroExMods(m)
  if (mods.length === 0) return
  const expired = removeTimed
    ? mods.filter((x) => x.permanent !== true || x.bundleId === INI_BALANCE_BUNDLE_ID)
    : []
  const goneIds = new Set(expired.map((x) => x.id))
  const goneBundles = new Set(expired.map((x) => x.bundleId).filter(Boolean))
  const keep = mods
    .filter((x) => !goneIds.has(x.id) && !goneBundles.has(x.parentBundleId))
    .map(({ addedNavIni: _old, ...x }) => ({ ...x, addedRound: 1 }))
  if (keep.length === 0) delete m[HERO_EX_MODS]
  else m[HERO_EX_MODS] = keep
}

/** Kampfstart (`removeTimed: false`) bzw. Kampfende (`removeTimed: true`). */
export async function resetHeroModsForCombat({ removeTimed }) {
  const items = await OBR.scene.items.getItems()
  const ids = items
    .filter((i) => i.metadata?.[TRACKER_ITEM_META_KEY])
    .map((i) => i.id)
  if (ids.length === 0) return
  await OBR.scene.items.updateItems(ids, (drafts) => {
    for (const d of drafts) {
      const m = d.metadata[TRACKER_ITEM_META_KEY]
      if (!m) continue
      if (!Array.isArray(m[HERO_EX_MODS]) && !m[HERO_EX_BLEED_ROUND] && !m[ZONE_ENTRY_KEY]) continue
      resetHeroModsInMeta(m, { removeTimed })
      patchHeroExModsWithAutoBundles(m, snapshotFromTrackerMeta(m), {
        round: 1,
        navIni: Number.POSITIVE_INFINITY,
      })
    }
  })
}

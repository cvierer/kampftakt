/**
 * Mods für eine ganze Gruppe anlegen und wieder entfernen — jeweils in genau
 * einem Schreibvorgang über alle betroffenen Token.
 *
 * `readSnapshot` ist `readHeroExpandSnapshot` und wird übergeben, weil
 * iniModMeta.js dieses Modul importiert.
 */
import OBR from '@owlbear-rodeo/sdk'
import {
  patchHeroExModsWithAutoBundles,
  snapshotFromTrackerMeta,
  updateLastSafeLeIfSafe,
} from './heroAutoMods.js'
import { syncDerivedRecalcDeltasInMeta } from './heroDerivedRecalcSync.js'
import {
  buildHeroExModRecord,
  countHeroModUiSlots,
  HERO_EX_MODS,
  HIT_ZONE_MOD_FIELD_IDS,
  listActiveMods,
  MAX_HERO_EX_MOD_UI_SLOTS,
  MOD_FIELD_LABEL,
  readHeroExMods,
} from './heroExMods.js'
import { readOwnerIniReferenceForMods } from './ownerIniReference.js'
import { getTokenListDisplayName, TRACKER_ITEM_META_KEY } from './participants.js'

const DERIVED_ATTRS = ['mu', 'kl', 'inn', 'ff', 'ge', 'kk', 'ko']

/** „Werte ableiten“ braucht alle beteiligten Eigenschaften als ganze Zahl. */
export const heroCanDerive = (snap) =>
  DERIVED_ATTRS.every((f) => /^-?\d+$/.test(String(snap[f] ?? '').trim()))

/**
 * Hat der Held den Wert, auf den ein Mod wirken soll? Leere oder ausgeblendete
 * Felder zählen nicht. Rüstung je Zone und BE gelten leer als 0.
 *
 * @param {Record<string, any>} snap `readHeroExpandSnapshot`
 * @param {string} field
 */
export function heroHasModField(snap, field) {
  if (HIT_ZONE_MOD_FIELD_IDS.includes(field)) {
    return snap.wappenDefs?.find((d) => d.id === field)?.active !== false
  }
  if (field === 'be') return true
  if (field === 'ae' && snap.showAe === false) return false
  if (field === 'au' && snap.showAu !== true) return false
  if (field === 'fk' && snap.showFk === false) return false
  if (['ke', 'gw', 'lo'].includes(field) && snap.extraField !== field) return false
  return String(snap[field] ?? '').trim() !== ''
}

/** Nach einer Mod-Änderung: Ableitungen und Automatik-Pakete im selben Draft nachziehen. */
export function refreshHeroModsMeta(m, ctx) {
  const ownerIni = readOwnerIniReferenceForMods(m)
  if (ownerIni != null && Number.isFinite(ownerIni)) {
    syncDerivedRecalcDeltasInMeta(m, {
      ownerIni,
      currentRound: ctx.round,
      currentNavIni: ctx.navIni,
    })
  }
  patchHeroExModsWithAutoBundles(m, snapshotFromTrackerMeta(m), ctx)
  updateLastSafeLeIfSafe(m)
}

export function countHeroSlots(meta, ctx) {
  const ownerIni = readOwnerIniReferenceForMods(meta)
  return countHeroModUiSlots(
    ownerIni != null && Number.isFinite(ownerIni)
      ? listActiveMods(meta, ownerIni, ctx.round, ctx.navIni)
      : readHeroExMods(meta)
  )
}

/**
 * @param {string[]} itemIds Gruppenmitglieder
 * @param {{
 *   mods: object[],
 *   derivedMods: object[],
 *   ctx: { round: number, navIni: number },
 *   readSnapshot: (meta: object) => Record<string, any>,
 * }} plan `mods`/`derivedMods` sind Argumente für `buildHeroExModRecord`
 * @returns {Promise<{ skipped: Map<string, string[]>, full: string[] }>}
 *   `skipped`: Feldkürzel → Heldennamen; `full`: Helden ohne freien Mod-Platz
 */
export async function applyModsToHeroes(
  itemIds,
  { mods, derivedMods, ctx, readSnapshot }
) {
  /** @type {Map<string, string[]>} */
  const skipped = new Map()
  /** @type {string[]} */
  const full = []
  await OBR.scene.items.updateItems(itemIds, (drafts) => {
    for (const d of drafts) {
      const m = d.metadata[TRACKER_ITEM_META_KEY]
      if (!m) continue
      const name = getTokenListDisplayName(d)
      const note = (label) => {
        if (!skipped.has(label)) skipped.set(label, [])
        skipped.get(label).push(name)
      }
      const snap = readSnapshot(m)
      const fitting = mods.filter((args) => {
        if (heroHasModField(snap, args.field)) return true
        note(MOD_FIELD_LABEL[args.field] ?? args.field)
        return false
      })
      let derived = derivedMods
      if (derived.length > 0) {
        const attrsOk = heroCanDerive(snap)
        if (!attrsOk) note('Ableitung')
        /* Ableitungen hängen am Mutter-Paket; ohne passende Zeile entfallen sie. */
        if (!attrsOk || (mods.length > 0 && fitting.length === 0)) derived = []
      }
      const records = [...fitting, ...derived]
        .map((args) => buildHeroExModRecord(args))
        .filter(Boolean)
      if (records.length === 0) continue
      const cur = Array.isArray(m[HERO_EX_MODS]) ? m[HERO_EX_MODS] : []
      const next = [...cur, ...records]
      if (countHeroSlots({ ...m, [HERO_EX_MODS]: next }, ctx) > MAX_HERO_EX_MOD_UI_SLOTS) {
        full.push(name)
        continue
      }
      m[HERO_EX_MODS] = next
      refreshHeroModsMeta(m, ctx)
    }
  })
  return { skipped, full }
}

/** Hinweistext zu übersprungenen Werten; leer, wenn alles angekommen ist. */
export function groupModNotice({ skipped, full }) {
  const parts = [...skipped].map(
    ([label, names]) => `${label} übersprungen bei ${names.join(', ')}`
  )
  if (full.length > 0) parts.push(`Kein freier Mod-Platz bei ${full.join(', ')}`)
  return parts.join(' · ')
}

/**
 * Gruppen-Herkunft der Mods, die ein Chip entfernen würde.
 *
 * @returns {{ groupRef: string, derivedOnly: boolean } | null}
 */
export function groupRemovalTarget(meta, { modId, bundleId }) {
  const hit = readHeroExMods(meta).filter((x) =>
    modId
      ? x.id === modId
      : x.bundleId === bundleId || x.parentBundleId === bundleId
  )
  const first = hit.find((x) => x.groupRef)
  if (!first) return null
  return {
    groupRef: first.groupRef,
    groupNo: first.groupNo,
    derivedOnly: hit.every((x) => x.derivedDynamic === true),
  }
}

/** Token, die Mods aus derselben Gruppen-Anwendung tragen. */
export function itemIdsWithGroupRef(items, { groupRef, derivedOnly }) {
  return (items ?? [])
    .filter((item) =>
      readHeroExMods(item?.metadata?.[TRACKER_ITEM_META_KEY]).some(
        (x) => x.groupRef === groupRef && (!derivedOnly || x.derivedDynamic)
      )
    )
    .map((item) => item.id)
}

export async function removeGroupMods(itemIds, { groupRef, derivedOnly }, ctx) {
  await OBR.scene.items.updateItems(itemIds, (drafts) => {
    for (const d of drafts) {
      const m = d.metadata[TRACKER_ITEM_META_KEY]
      if (!m || !Array.isArray(m[HERO_EX_MODS])) continue
      const next = m[HERO_EX_MODS].filter(
        (x) => x?.groupRef !== groupRef || (derivedOnly && !x.derivedDynamic)
      )
      if (next.length === 0) delete m[HERO_EX_MODS]
      else m[HERO_EX_MODS] = next
      refreshHeroModsMeta(m, ctx)
    }
  })
}
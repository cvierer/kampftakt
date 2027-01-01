/**
 * Mod-Zonen: Einstellungen an der Form und die Frage, wer darin steht.
 */
import { isImage } from '@owlbear-rodeo/sdk'
import { DERIVED_RECALC_FIELDS } from './heroExpandDerivedRecalc.js'
import { readHeroGroups } from './heroGroups.js'
import {
  buildHeroExModRecord,
  MOD_FIELDS,
  normalizeModChipColor,
  normalizeModLabel,
} from './heroExMods.js'
import { tokenCenterScene } from './heroOrientationRingsOverlay.js'
import { isPointInZone, isZoneShape } from './modZoneGeometry.js'
import { TRACKER_ID, TRACKER_ITEM_META_KEY } from './participants.js'

/** Metadaten-Schlüssel an der Form. */
export const MOD_ZONE_KEY = `${TRACKER_ID}/modZone`

/** Kennung der Mod-Pakete aus Zonen (nicht zu verwechseln mit `auto-zone-`). */
export const ZONE_MOD_BUNDLE_PREFIX = 'modzone-'

export const isZoneModBundle = (bundleId) =>
  String(bundleId ?? '').startsWith(ZONE_MOD_BUNDLE_PREFIX)

/**
 * @returns {{ name: string, on: boolean, chipColor: string | null,
 *   derive: boolean, groups: number[],
 *   mods: { field: string, delta: number, absolute: boolean, duration?: number,
 *     accrual?: string }[] }}
 */
export function readZoneConfig(item) {
  const raw = item?.metadata?.[MOD_ZONE_KEY] ?? {}
  return {
    name: normalizeModLabel(raw.name),
    on: raw.on !== false,
    derive: raw.derive === true,
    chipColor: normalizeModChipColor(raw.chipColor),
    groups: readHeroGroups({ heroGroup: raw.groups }),
    mods: (Array.isArray(raw.mods) ? raw.mods : []).filter(
      (m) => MOD_FIELDS.includes(m?.field) && Number.isFinite(Number(m.delta))
    ),
  }
}

/** Eingeschaltete Zonen mit Werten, in fester Reihenfolge. */
export function activeZones(items) {
  return items
    .filter((i) => i.metadata?.[MOD_ZONE_KEY] && isZoneShape(i))
    .filter((i) => {
      const cfg = readZoneConfig(i)
      return cfg.on && cfg.mods.length > 0
    })
    .sort((a, b) => a.id.localeCompare(b.id))
}

/** Zonen, die auf diesen Kämpfer wirken (Token-Mitte und Zielgruppe). */
export function zonesForHero(hero, zones, dpi) {
  const meta = hero.metadata?.[TRACKER_ITEM_META_KEY]
  if (!meta || zones.length === 0) return []
  const center = isImage(hero) ? tokenCenterScene(hero, dpi) : hero.position
  const groups = readHeroGroups(meta)
  return zones.filter((zone) => {
    const target = readZoneConfig(zone).groups
    if (target.length > 0 && !target.some((g) => groups.includes(g))) return false
    return isPointInZone(center, zone)
  })
}

/** Ändert sich dies, beginnen Dauer und Aufsummieren für alle in der Zone neu. */
export function zoneTimingSignature(zone) {
  const { mods, derive } = readZoneConfig(zone)
  return JSON.stringify([
    derive,
    mods.map((m) => [m.field, m.delta, m.absolute === true, m.duration ?? 0, m.accrual ?? '']),
  ])
}

/**
 * Mod-Datensätze, die eine Zone bei einem Helden anlegt.
 *
 * @param {any} zone
 * @param {{ round: number, nav: number }} start Zeitpunkt des Betretens
 */
export function zoneModRecords(zone, start) {
  const cfg = readZoneConfig(zone)
  const bundleId = `${ZONE_MOD_BUNDLE_PREFIX}${zone.id}`
  const shared = {
    label: cfg.name || 'Zone',
    chipColor: cfg.chipColor ?? undefined,
    currentRound: start.round,
    currentNavIni: start.nav,
  }
  const record = (id, args) => {
    const built = buildHeroExModRecord({ ...shared, ...args })
    return built && { ...built, id }
  }
  const rows = cfg.mods.map((mod, index) => {
    /* LE mit „immer jede“ wird je Takt wirklich gebucht und bleibt. */
    const booked = mod.field === 'le' && !mod.absolute && Boolean(mod.accrual)
    return record(`${bundleId}-${index}`, {
      field: mod.field,
      delta: mod.delta,
      absolute: mod.absolute === true,
      accrual: mod.accrual,
      duration: mod.duration || 1,
      permanent: !mod.duration,
      booked,
      bundleId,
    })
  })
  const derived = !cfg.derive
    ? []
    : DERIVED_RECALC_FIELDS.map((field) =>
        record(`${bundleId}:d-${field}`, {
          field,
          delta: 0,
          duration: 1,
          permanent: true,
          derivedDynamic: true,
          bundleId: `${bundleId}:d`,
          parentBundleId: bundleId,
        })
      )
  return [...rows, ...derived].filter(Boolean)
}

/** Vergleichswert für Soll/Ist; abgeleitete Deltas rechnet erst der Abgleich aus. */
export function zoneModSignature(mods) {
  return mods
    .filter((m) => isZoneModBundle(m.bundleId))
    .map((m) =>
      [
        m.id,
        m.field,
        m.derivedDynamic ? '' : m.delta,
        m.absolute === true,
        m.label,
        m.chipColor ?? '',
        m.duration,
        m.permanent === true,
        m.accrual ?? '',
        m.booked === true,
        m.addedRound,
        m.addedNavIni,
      ].join('|')
    )
    .sort()
    .join(';')
}

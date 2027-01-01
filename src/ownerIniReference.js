import { getCombat } from './combatRoom.js'
import { computeIniFromIbBeW6 } from './iniCompute.js'

/** Gleiche Tracker-Meta-Schlüssel wie `HERO_EX_*` in iniModMeta (zyklusfrei). */
const META_IB = 'heroExIb'
const META_BE = 'heroExBe'
const META_W6 = 'heroExW6'

/**
 * Referenz-INI für Helden-Mods (Ticks, Restlaufzeit, Delta-Kontext):
 * im Kampf die gespeicherte Listen-INI; sonst zuerst IB − BE + W6, dann Listen-INI.
 *
 * @param {Record<string, unknown> | undefined} meta — Tracker-Item-Meta
 * @returns {number | null}
 */
export function readOwnerIniReferenceForMods(meta) {
  const raw = String(meta?.initiative ?? '')
    .trim()
    .replace(',', '.')
  const listIni = raw !== '' && Number.isFinite(Number(raw)) ? Number(raw) : null
  if (listIni !== null && getCombat()?.started) return listIni
  const fromIb = computeIniFromIbBeW6(meta?.[META_IB], meta?.[META_BE], meta?.[META_W6])
  if (fromIb != null && Number.isFinite(fromIb)) return fromIb
  return listIni
}

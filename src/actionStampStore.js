/**
 * Aktions-Stempel in den Raum-Metadaten: je Stempel ein eigener, kurzer
 * Eintrag. So überschreiben sich gleichzeitige Klicks nicht, und Owlbears
 * 16-kB-Grenze reicht für große Kämpfe.
 */
export const STAMPS_KEY = 'kampftakt.tracker/actionStamps'
const PREFIX = `${STAMPS_KEY}/`

const FLAGS = [
  'paradeExtra',
  'abwFromSplit',
  'heroExtraStamp',
  'convertedShield',
  'abwSplit',
]

function pack(e) {
  const out = { i: e.itemId, f: e.field }
  if (e.anchorRowId !== e.itemId) out.r = e.anchorRowId ?? 0
  if (e.anchorPhaseLinkId) out.p = e.anchorPhaseLinkId
  if (e.zaoLinkId) out.z = e.zaoLinkId === e.anchorPhaseLinkId ? 1 : e.zaoLinkId
  const bits = FLAGS.reduce((n, key, bit) => (e[key] ? n | (1 << bit) : n), 0)
  if (bits) out.b = bits
  if (e.paradeExtraSlot != null) out.s = e.paradeExtraSlot
  return out
}

function unpack(id, v) {
  const out = {
    id,
    itemId: v.i,
    field: v.f,
    anchorRowId: v.r === 0 ? null : (v.r ?? v.i),
    anchorPhaseLinkId: v.p ?? null,
    zaoLinkId: v.z === 1 ? v.p : (v.z ?? null),
  }
  FLAGS.forEach((key, bit) => {
    if (v.b & (1 << bit)) out[key] = true
  })
  if (v.s != null) out.paradeExtraSlot = v.s
  return out
}

/** Zeitpunkt aus der Stempel-ID (`stamp_<ms>_<zufall>`). */
const stampTime = (e) => Number(String(e.id).split('_')[1]) || 0

/**
 * Alle Stempel in Anlage-Reihenfolge, auch aus dem früheren Sammeleintrag.
 * Rohform für `normalizeActionStamps`.
 */
export function rawActionStamps(roomMeta) {
  const legacy = roomMeta?.[STAMPS_KEY]
  const single = Object.entries(roomMeta ?? {})
    .filter(([key, value]) => key.startsWith(PREFIX) && value)
    .map(([key, value]) => unpack(key.slice(PREFIX.length), value))
    .sort((a, b) => stampTime(a) - stampTime(b))
  return {
    anchorId: legacy?.anchorId ?? null,
    entries: [...(legacy?.entries ?? []), ...single],
  }
}

/**
 * Metadaten-Patch, der nur die geänderten Stempel anfasst.
 *
 * @param {Record<string, unknown>} roomMeta Stand vor der Änderung
 * @param {object[]} before
 * @param {object[]} after
 */
export function actionStampPatch(roomMeta, before, after) {
  const migrate = Boolean(roomMeta?.[STAMPS_KEY])
  const old = new Map(before.map((e) => [e.id, JSON.stringify(pack(e))]))
  const patch = {}
  for (const e of after) {
    const packed = pack(e)
    if (migrate || old.get(e.id) !== JSON.stringify(packed)) {
      patch[PREFIX + e.id] = packed
    }
    old.delete(e.id)
  }
  for (const id of old.keys()) patch[PREFIX + id] = undefined
  if (migrate) patch[STAMPS_KEY] = undefined
  return patch
}

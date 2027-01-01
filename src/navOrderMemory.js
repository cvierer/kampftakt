/**
 * Merkt die Zugreihenfolge beim Betreten einer Zeile. Verschwindet die aktive
 * Zeile oder ändert sich ihre INI, geht es von dieser Reihenfolge aus weiter:
 * niemand wird übersprungen und die Navigation bleibt nicht hängen.
 */
import OBR from '@owlbear-rodeo/sdk'
import { TRACKER_ITEM_META_KEY } from './participants.js'
import { readRoomLocal, writeRoomLocal } from './roomLocalStorage.js'

/* Im Browser der Spielleitung, damit die Reihenfolge das Neuladen übersteht. */
const STORAGE_KEY = 'kampftakt_nav_order_v1'

let memory = null

function store(next) {
  memory = next
  try {
    writeRoomLocal(STORAGE_KEY, next ? JSON.stringify(next) : null)
  } catch {
    /* ohne Speicher gilt nur der Stand dieser Sitzung */
  }
}

function recall() {
  if (memory) return memory
  try {
    const raw = JSON.parse(readRoomLocal(STORAGE_KEY) || 'null')
    return Array.isArray(raw?.keys) ? raw : null
  } catch {
    return null
  }
}

const positionKey = (c) =>
  `${c.round}|${c.currentItemId}|${c.currentPhaseLinkId || ''}`

const stepKey = (s) =>
  s.kind === 'phase' ? `${s.ownerId}+${s.linkId}` : `${s.id}`

const combatStepKey = (c) =>
  c.currentPhaseLinkId
    ? `${c.currentItemId}+${c.currentPhaseLinkId}`
    : `${c.currentItemId}`

/** INI (und Phasen-Offset) der aktiven Zeile; fehlt das Token, leer. */
async function activeSignature(combat) {
  const items = await OBR.scene.items.getItems()
  const meta = items?.find((i) => i.id === combat.currentItemId)?.metadata?.[
    TRACKER_ITEM_META_KEY
  ]
  if (!meta) return ''
  const link = meta.phases?.links?.find(
    (l) => l.id === combat.currentPhaseLinkId
  )
  return `${meta.initiative ?? ''}|${link?.offset ?? ''}`
}

export async function rememberNavOrder(combat, steps) {
  if (!combat?.started || combat.roundIntroPending || !steps?.length) return
  const keys = steps.map(stepKey)
  if (!keys.includes(combatStepKey(combat))) return
  store({
    position: positionKey(combat),
    keys,
    signature: await activeSignature(combat),
  })
}

export function forgetNavOrder() {
  store(null)
}

/**
 * Nachbarschritt aus der gemerkten Reihenfolge – nur wenn die aktive Zeile
 * verschwunden ist oder ihre INI sich geändert hat, sonst `null`.
 *
 * @param {1 | -1} direction
 */
export async function rememberedNeighbor(combat, steps, direction) {
  const known = recall()
  if (!known || known.position !== positionKey(combat)) return null
  const current = combatStepKey(combat)
  const present = steps.some((s) => stepKey(s) === current)
  if (present && (await activeSignature(combat)) === known.signature) {
    return null
  }
  const byKey = new Map(steps.map((s) => [stepKey(s), s]))
  for (
    let i = known.keys.indexOf(current) + direction;
    i >= 0 && i < known.keys.length;
    i += direction
  ) {
    const step = byKey.get(known.keys[i])
    if (step) return step
  }
  return null
}

/**
 * Merkt die Zugreihenfolge beim Betreten einer Zeile. Verschwindet die aktive
 * Zeile oder ändert sich ihre INI, geht es von dieser Reihenfolge aus weiter:
 * niemand wird übersprungen und die Navigation bleibt nicht hängen.
 */
import OBR from '@owlbear-rodeo/sdk'
import { TRACKER_ITEM_META_KEY } from './participants.js'

let memory = null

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
  memory = {
    position: positionKey(combat),
    keys,
    signature: await activeSignature(combat),
  }
}

export function forgetNavOrder() {
  memory = null
}

/**
 * Nachbarschritt aus der gemerkten Reihenfolge – nur wenn die aktive Zeile
 * verschwunden ist oder ihre INI sich geändert hat, sonst `null`.
 *
 * @param {1 | -1} direction
 */
export async function rememberedNeighbor(combat, steps, direction) {
  if (!memory || memory.position !== positionKey(combat)) return null
  const current = combatStepKey(combat)
  const present = steps.some((s) => stepKey(s) === current)
  if (present && (await activeSignature(combat)) === memory.signature) {
    return null
  }
  const byKey = new Map(steps.map((s) => [stepKey(s), s]))
  for (
    let i = memory.keys.indexOf(current) + direction;
    i >= 0 && i < memory.keys.length;
    i += direction
  ) {
    const step = byKey.get(memory.keys[i])
    if (step) return step
  }
  return null
}

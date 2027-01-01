/**
 * Füllstand der Raumdaten (Owlbear: 16 kB): Warnung und Aufräumen.
 */
import OBR from '@owlbear-rodeo/sdk'
import {
  MANUAL_INI_TIE_OVERRIDE_KEY,
  pullManualIniTieOverridesFromRoom,
} from './manualIniTieOverrides.js'
import { TRACKER_ITEM_META_KEY } from './participants.js'
import {
  FULL_INI_TIE_ORDER_KEY,
  pullFullIniTieOrderFromRoom,
  pullZaoRootTieOrderFromRoom,
  ZAO_ROOT_TIE_ORDER_KEY,
} from './phaseLinks.js'

export const ROOM_LIMIT_BYTES = 16 * 1024
const WARN_SHARE = 0.75

async function roomUsage() {
  const meta = await OBR.room.getMetadata()
  const bytes = new TextEncoder().encode(JSON.stringify(meta)).length
  return { meta, share: bytes / ROOM_LIMIT_BYTES }
}

/** Nur ein Hinweis: darf den Kampfablauf nie abbrechen. */
export async function warnIfRoomNearlyFull() {
  try {
    const { share } = await roomUsage()
    if (share < WARN_SHARE) return
    void OBR.notification?.show(
      `Owlbear-Raumspeicher zu ${Math.round(share * 100)} % voll. Stempel können verloren gehen.`,
      'WARNING'
    )
  } catch (err) {
    console.warn('[kampftakt] Raumspeicher nicht lesbar', err)
  }
}

/**
 * Kampfende: Die Reihenfolgen verweisen auf gelöschte 2.AO-Zeilen und fallen
 * weg. Getauschte INI-Gleichstände bleiben; erst wenn der Platz knapp ist,
 * gehen die Paare, deren Figuren nicht in dieser Szene kämpfen.
 */
export async function cleanupRoomOrderData() {
  await OBR.room.setMetadata({
    [FULL_INI_TIE_ORDER_KEY]: undefined,
    [ZAO_ROOT_TIE_ORDER_KEY]: undefined,
  })
  await pullFullIniTieOrderFromRoom()
  await pullZaoRootTieOrderFromRoom()

  const { meta, share } = await roomUsage()
  const pairs = meta[MANUAL_INI_TIE_OVERRIDE_KEY]
  if (share < WARN_SHARE || !Array.isArray(pairs)) return
  const items = await OBR.scene.items.getItems((i) =>
    Boolean(i.metadata?.[TRACKER_ITEM_META_KEY])
  )
  const ids = new Set(items.map((i) => i.id))
  await OBR.room.setMetadata({
    [MANUAL_INI_TIE_OVERRIDE_KEY]: pairs.filter((pair) =>
      String(pair).split('|').every((id) => ids.has(id))
    ),
  })
  await pullManualIniTieOverridesFromRoom()
}

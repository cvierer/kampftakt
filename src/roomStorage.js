/**
 * Füllstand der Raumdaten (Owlbear: 16 kB): Warnung und Aufräumen.
 */
import OBR from '@owlbear-rodeo/sdk'
import { STAMPS_KEY } from './actionStampStore.js'
import {
  MANUAL_INI_TIE_OVERRIDE_KEY,
  pullManualIniTieOverridesFromRoom,
} from './manualIniTieOverrides.js'
import { TRACKER_ID, TRACKER_ITEM_META_KEY } from './participants.js'
import {
  FULL_INI_TIE_ORDER_KEY,
  pullFullIniTieOrderFromRoom,
  pullZaoRootTieOrderFromRoom,
  ZAO_ROOT_TIE_ORDER_KEY,
} from './phaseLinks.js'

export const ROOM_LIMIT_BYTES = 16 * 1024
const WARN_SHARE = 0.85
/** Ab hier darf das Kampfende alte Gleichstand-Paare entfernen. */
const CLEANUP_SHARE = 0.75
/** Erneut warnen erst, wenn der Füllstand so viel weiter gestiegen ist. */
const WARN_AGAIN_STEP = 0.05

let warnedShare = 0

async function roomUsage() {
  const meta = await OBR.room.getMetadata()
  const bytes = new TextEncoder().encode(JSON.stringify(meta)).length
  return { meta, share: bytes / ROOM_LIMIT_BYTES }
}

/** Wer wie viel belegt, z. B. „verbrauchte Aktionen 20 %“. */
function usageBreakdown(meta) {
  const parts = {
    'verbrauchte Aktionen': 0,
    'Einstellungen und Trefferzonen': 0,
    'übrige Kampfdaten': 0,
    'andere Erweiterungen': 0,
  }
  for (const [key, value] of Object.entries(meta)) {
    const name = !key.startsWith(`${TRACKER_ID}/`)
      ? 'andere Erweiterungen'
      : key.startsWith(STAMPS_KEY)
        ? 'verbrauchte Aktionen'
        : key === `${TRACKER_ID}/roomSettings`
          ? 'Einstellungen und Trefferzonen'
          : 'übrige Kampfdaten'
    parts[name] += new TextEncoder().encode(JSON.stringify({ [key]: value })).length
  }
  return Object.entries(parts)
    .map(([name, bytes]) => [name, Math.round((bytes / ROOM_LIMIT_BYTES) * 100)])
    .filter(([, percent]) => percent > 0)
    .map(([name, percent]) => `${name} ${percent} %`)
    .join(', ')
}

/** Nur ein Hinweis: darf den Kampfablauf nie abbrechen. */
export async function warnIfRoomNearlyFull() {
  try {
    const { meta, share } = await roomUsage()
    if (share <= WARN_SHARE) {
      warnedShare = 0
      return
    }
    if (share < warnedShare + WARN_AGAIN_STEP) return
    warnedShare = share
    void OBR.notification?.show(
      `Raumspeicher zu ${Math.round(share * 100)} % voll (${usageBreakdown(meta)}). Wird er ganz voll, lassen sich verbrauchte Aktionen nicht mehr eintragen.`,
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
  if (share < CLEANUP_SHARE || !Array.isArray(pairs)) return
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

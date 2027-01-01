/**
 * Hintergrundskript (background.html): läuft auch bei geschlossenem
 * Kampflisten-Fenster. Nur beim Meister aktiv.
 */
import OBR from '@owlbear-rodeo/sdk'
import { assetUrl } from './assetUrl.js'
import { initCombatRoom, onCombatChange } from './combatRoom.js'
import { initEditAccess, isGmSync } from './editAccess.js'
import { syncModZones } from './modZoneSync.js'
import { createOverlaySyncQueue } from './overlaySyncQueue.js'
import { TRACKER_ID } from './participants.js'

/** Rechtsklick auf Kreis/Rechteck: Zonen-Fenster öffnen. */
function setupZoneMenu() {
  OBR.contextMenu.create({
    id: `${TRACKER_ID}/zone-menu`,
    icons: [
      {
        icon: assetUrl('zone.svg'),
        label: 'Mod-Zone',
        filter: {
          roles: ['GM'],
          max: 1,
          every: [
            { key: 'type', value: 'SHAPE' },
            { key: 'shapeType', value: 'TRIANGLE', operator: '!=' },
            { key: 'shapeType', value: 'HEXAGON', operator: '!=' },
          ],
        },
      },
    ],
    onClick(context, elementId) {
      OBR.popover.open({
        id: `${TRACKER_ID}/zone-popover`,
        url: `${assetUrl('zone.html')}?id=${encodeURIComponent(context.items[0].id)}`,
        width: 640,
        height: 200,
        anchorElementId: elementId,
      })
    },
  })
}

function watchZones() {
  let shown = new Set()
  const queue = createOverlaySyncQueue(
    async () => {
      if (!isGmSync() || !(await OBR.scene.isReady())) return
      const notices = await syncModZones(await OBR.scene.items.getItems())
      const fresh = notices.filter((n) => !shown.has(n))
      shown = new Set(notices)
      if (fresh.length > 0) void OBR.notification.show(fresh.join(' · '), 'WARNING')
    },
    (err) => console.warn('[kampftakt] Mod-Zonen', err)
  )
  OBR.scene.items.onChange(() => queue.request())
  OBR.scene.onReadyChange(() => queue.request())
  OBR.player.onChange(() => queue.request())
  /* Weiterschalten ändert nur den Raum: Ablauf von Zonenmods danach erneut prüfen. */
  onCombatChange(() => queue.request())
  queue.request()
}

if (OBR.isAvailable) {
  OBR.onReady(async () => {
    /* Kampfstand und Raum-Einstellungen (Trefferzonen) vor dem ersten Schreiben. */
    await initCombatRoom()
    await initEditAccess()
    setupZoneMenu()
    watchZones()
  })
}

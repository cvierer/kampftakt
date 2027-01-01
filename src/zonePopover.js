/**
 * Einstieg des Kontextmenü-Popovers „Mod-Zone“ (zone.html).
 */
import './style.css'
import OBR from '@owlbear-rodeo/sdk'
import { initEditAccess, isGmSync } from './editAccess.js'
import { MOD_ZONE_KEY, readZoneConfig } from './modZoneData.js'
import { TRACKER_ID } from './participants.js'
import { mountZoneEditor } from './zoneEditor.js'

if (OBR.isAvailable) {
  OBR.onReady(async () => {
    await initEditAccess()
    if (!isGmSync()) return
    const id = new URLSearchParams(window.location.search).get('id') ?? ''
    const [shape] = await OBR.scene.items.getItems([id])
    if (!shape) return
    const close = () => OBR.popover.close(`${TRACKER_ID}/zone-popover`)
    const write = async (mutate) => {
      await OBR.scene.items.updateItems([id], (drafts) => {
        for (const d of drafts) mutate(d.metadata)
      })
      await close()
    }
    const root = document.querySelector('#zone-root')
    mountZoneEditor(root, {
      config: readZoneConfig(shape),
      onSave: (config) => void write((meta) => (meta[MOD_ZONE_KEY] = config)),
      onRemove: () => void write((meta) => delete meta[MOD_ZONE_KEY]),
      onClose: () => void close(),
    })
    /* Fenster nur so hoch wie der Inhalt. */
    new ResizeObserver(() => {
      const height = Math.ceil(root.firstElementChild?.scrollHeight ?? 0)
      if (height > 0) void OBR.popover.setHeight(`${TRACKER_ID}/zone-popover`, height + 2)
    }).observe(root)
  })
}

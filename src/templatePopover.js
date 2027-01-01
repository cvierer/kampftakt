/**
 * Einstieg des Kontextmenü-Popovers „Kämpfer-Vorlage“ (template.html).
 */
import OBR from '@owlbear-rodeo/sdk'
import { initCombatRoom } from './combatRoom.js'
import { initEditAccess, isGmSync } from './editAccess.js'
import { mountTemplatePicker } from './heroTemplatePicker.js'
import { TRACKER_ID } from './participants.js'
import { pullRoomSettingsFromRoom } from './roomSettings.js'

if (OBR.isAvailable) {
  OBR.onReady(async () => {
    await initCombatRoom()
    await initEditAccess()
    await pullRoomSettingsFromRoom()
    if (!isGmSync()) return
    const ids = (new URLSearchParams(window.location.search).get('ids') ?? '')
      .split(',')
      .filter(Boolean)
    mountTemplatePicker(document.querySelector('#template-root'), {
      items: ids.length > 0 ? await OBR.scene.items.getItems(ids) : [],
      onClose: () => void OBR.popover.close(`${TRACKER_ID}/template-popover`),
    })
  })
}

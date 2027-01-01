import OBR from '@owlbear-rodeo/sdk'
import { assetUrl } from './assetUrl.js'
import { canEditSceneItem, isEditAccessReady, isGmSync } from './editAccess.js'
import { DEFAULT_TRACKER_KR_COUNTERS } from './krCounters.js'

const ID = 'kampftakt.tracker'

/** Leere Tracker-Metadaten eines neu in die Kampfliste aufgenommenen Tokens. */
export function newTrackerMeta() {
  return {
    initiative: '',
    ...DEFAULT_TRACKER_KR_COUNTERS,
    lhMax: 0,
    lhRemaining: 0,
  }
}

function setupTemplateMenu() {
  OBR.contextMenu.create({
    id: `${ID}/template-menu`,
    icons: [
      {
        icon: assetUrl('template.svg'),
        label: 'Kämpfer-Vorlage',
        filter: {
          roles: ['GM'],
          every: [{ key: 'layer', value: 'CHARACTER' }],
        },
      },
    ],
    onClick(context, elementId) {
      const ids = context.items.map((item) => item.id).join(',')
      OBR.popover.open({
        id: `${ID}/template-popover`,
        url: `${assetUrl('template.html')}?ids=${encodeURIComponent(ids)}`,
        width: 340,
        height: 460,
        anchorElementId: elementId,
      })
    },
  })
}

/** Knöpfe G1–G4 direkt im Rechtsklick-Menü (group.html). */
function setupGroupMenu() {
  OBR.contextMenu.create({
    id: `${ID}/group-menu`,
    icons: [
      {
        icon: assetUrl('group.svg'),
        label: 'Gruppe',
        filter: {
          roles: ['GM'],
          every: [
            { key: 'layer', value: 'CHARACTER' },
            { key: ['metadata', `${ID}/metadata`], operator: '!=', value: undefined },
          ],
        },
      },
    ],
    embed: { url: assetUrl('group.html'), height: 48 },
  })
}

export function setupContextMenu() {
  setupTemplateMenu()
  setupGroupMenu()
  OBR.contextMenu.create({
    id: `${ID}/context-menu`,
    icons: [
      {
        icon: assetUrl('add.svg'),
        label: 'Zum Kampf hinzufügen',
        filter: {
          roles: ['GM'],
          every: [
            { key: 'layer', value: 'CHARACTER' },
            { key: ['metadata', `${ID}/metadata`], value: undefined },
          ],
        },
      },
      {
        icon: assetUrl('remove.svg'),
        label: 'Vom Kampf entfernen',
        filter: {
          roles: ['GM'],
          every: [{ key: 'layer', value: 'CHARACTER' }],
        },
      },
    ],
    onClick(context) {
      if (!isEditAccessReady() || !isGmSync()) return
      const allowed = context.items.filter(canEditSceneItem)
      if (allowed.length === 0) return
      const addToInitiative = allowed.every(
        (item) => item.metadata[`${ID}/metadata`] === undefined
      )
      if (addToInitiative) {
        OBR.scene.items.updateItems(allowed, (items) => {
          for (const item of items) {
            item.metadata[`${ID}/metadata`] = newTrackerMeta()
          }
        })
      } else {
        OBR.scene.items.updateItems(allowed, (items) => {
          for (const item of items) {
            delete item.metadata[`${ID}/metadata`]
          }
        })
      }
    },
  })
}

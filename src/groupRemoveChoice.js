/**
 * Entfernen eines Gruppenmods: „Nur dieser Held“ oder „Ganze Gruppe“.
 */
import OBR from '@owlbear-rodeo/sdk'
import { askChoice } from './confirmDialog.js'
import { isGmSync } from './editAccess.js'
import {
  groupRemovalTarget,
  itemIdsWithGroupRef,
  removeGroupMods,
} from './heroGroupMods.js'
import { heroGroupMemberNames } from './heroGroups.js'

/**
 * @param {Record<string, unknown>} meta Tracker-Meta des angezeigten Helden
 * @param {{ modId?: string, bundleId?: string }} ref zu entfernender Chip
 * @param {{ round: number, navIni: number }} ctx
 * @returns {Promise<'single' | 'group' | 'cancel'>} bei `single` entfernt der
 *   Aufrufer selbst, bei `group` ist bereits alles entfernt
 */
export async function removeWithGroupChoice(meta, ref, ctx) {
  const target = isGmSync() ? groupRemovalTarget(meta, ref) : null
  if (!target) return 'single'
  const items = await OBR.scene.items.getItems()
  const ids = itemIdsWithGroupRef(items, target)
  if (ids.length < 2) return 'single'
  const names = heroGroupMemberNames(items.filter((item) => ids.includes(item.id)))
  const answer = await askChoice(`Diesen Gruppenmod haben ${ids.length} Helden: ${names}.`, [
    { label: 'Nur dieser Held', value: 'single', focus: true },
    { label: 'Ganze Gruppe', value: 'group', primary: true },
    { label: 'Abbrechen', value: 'cancel' },
  ])
  if (answer === 'group') await removeGroupMods(ids, target, ctx)
  return answer ?? 'cancel'
}

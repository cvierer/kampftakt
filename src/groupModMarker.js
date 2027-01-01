/**
 * Kleine Marke „G1“ am Mod-Kästchen eines Gruppenmods (nur Spielleitung).
 * Die Namen werden erst beim Überfahren ermittelt.
 */
import OBR from '@owlbear-rodeo/sdk'
import { el } from './dom.js'
import { isGmSync } from './editAccess.js'
import { groupRemovalTarget, itemIdsWithGroupRef } from './heroGroupMods.js'
import { heroGroupMemberNames } from './heroGroups.js'

/**
 * @param {HTMLElement} chip
 * @param {Record<string, unknown>} meta Tracker-Meta des angezeigten Helden
 * @param {{ modId?: string, bundleId?: string }} ref Mods hinter diesem Kästchen
 * @returns {HTMLElement | null}
 */
export function createGroupModMarker(chip, meta, ref) {
  const target = isGmSync() ? groupRemovalTarget(meta, ref) : null
  if (!target) return null
  const name = target.groupNo ? `G${target.groupNo}` : 'G'
  const marker = el('span', {
    className: 'init-hero-ex__mod-chip-card__group',
    textContent: name,
    title: `Gruppenmod ${name}`,
  })
  let baseTitle = null
  chip.addEventListener('pointerenter', async () => {
    baseTitle ??= chip.title
    const items = await OBR.scene.items.getItems()
    const ids = new Set(itemIdsWithGroupRef(items, target))
    const members = items.filter((item) => ids.has(item.id))
    const info = `Gruppenmod ${name}, noch bei ${members.length} ${
      members.length === 1 ? 'Held' : 'Helden'
    }: ${heroGroupMemberNames(members)}`
    marker.title = info
    chip.title = `${info}\n${baseTitle}`
    const label = chip.querySelector('.init-hero-ex__mod-chip-card__label-line')
    if (label) label.title = chip.title
  })
  return marker
}

/**
 * Kämpfer-Gruppen G1–G4: Zuordnung am Token (Tracker-Meta).
 * Bewusst schlank, damit das Kontextmenü (group.html) schnell lädt.
 */
import OBR from '@owlbear-rodeo/sdk'
import { getTokenListDisplayName, TRACKER_ITEM_META_KEY } from './participants.js'

/**
 * Tracker-Meta: Liste der Gruppen 1–4 (fehlt = keine). V1412 speicherte eine
 * einzelne Zahl; sie wird weiter gelesen und beim nächsten Ändern übernommen.
 * Kein Heldenblock-Wert, Vorlagen lassen ihn stehen.
 */
export const HERO_GROUP = 'heroGroup'

export const HERO_GROUP_IDS = Object.freeze([1, 2, 3, 4])

/**
 * @param {Record<string, unknown> | undefined} meta
 * @returns {number[]} aufsteigend, ohne Doppelte
 */
export function readHeroGroups(meta) {
  const list = [meta?.[HERO_GROUP]].flat().map(Number)
  return HERO_GROUP_IDS.filter((id) => list.includes(id))
}

/** Kampflisten-Mitglieder einer Gruppe. */
export function heroGroupMembers(items, group) {
  return (items ?? []).filter((item) =>
    readHeroGroups(item?.metadata?.[TRACKER_ITEM_META_KEY]).includes(group)
  )
}

export function heroGroupMemberNames(members) {
  return members.map((item) => getTokenListDisplayName(item)).join(', ')
}

/* Nacheinander schreiben, damit schnelle Klicks sich nicht überholen. */
let writeQueue = Promise.resolve()

/**
 * Schaltet eine Gruppe anhand des gespeicherten Stands um: Haben alle Token
 * sie, wird sie entfernt, sonst bekommen sie alle.
 *
 * @param {string[]} itemIds
 * @param {number} group 1–4, 0 entfernt alle Zuordnungen
 */
export function toggleHeroGroup(itemIds, group) {
  if (!itemIds?.length) return Promise.resolve()
  const run = () =>
    OBR.scene.items.updateItems(itemIds, (drafts) => {
      const metas = drafts.map((d) => d.metadata[TRACKER_ITEM_META_KEY]).filter(Boolean)
      const remove = metas.every((m) => readHeroGroups(m).includes(group))
      for (const m of metas) {
        const cur = readHeroGroups(m)
        const next = !group
          ? []
          : remove
            ? cur.filter((id) => id !== group)
            : HERO_GROUP_IDS.filter((id) => id === group || cur.includes(id))
        if (next.length > 0) m[HERO_GROUP] = next
        else delete m[HERO_GROUP]
      }
    })
  writeQueue = writeQueue.then(run, run)
  return writeQueue
}

/**
 * Zielwahl-Leiste H G1 G2 G3 G4 in der Kopfzeile des Mod-Fensters (nur Spielleitung).
 * H (nur dieser Held) ist bei jedem Öffnen vorausgewählt.
 */
import OBR from '@owlbear-rodeo/sdk'
import { el } from './dom.js'
import { isGmSync } from './editAccess.js'
import { HERO_GROUP_IDS, heroGroupMembers, heroGroupMemberNames } from './heroGroups.js'

/** @param {{ onChange: () => void }} opts */
export function createModTargetPicker({ onChange }) {
  let group = 0
  /** @type {import('@owlbear-rodeo/sdk').Item[]} */
  let items = []

  const buttons = [0, ...HERO_GROUP_IDS].map((id) => {
    const btn = el('button', {
      type: 'button',
      className: 'kampf-mod-target__btn',
      onclick: (e) => {
        e.preventDefault()
        e.stopPropagation()
        select(id)
      },
    })
    btn.dataset.group = String(id)
    return btn
  })
  const root = el(
    'div',
    { className: 'kampf-mod-target', hidden: true, title: 'Anwenden auf' },
    ...buttons
  )
  root.setAttribute('role', 'group')
  root.setAttribute('aria-label', 'Anwenden auf')

  function paint() {
    for (const btn of buttons) {
      const id = Number(btn.dataset.group)
      const members = id ? heroGroupMembers(items, id) : []
      btn.textContent = id ? `G${id}` : 'H'
      btn.title = !id
        ? 'Nur dieser Held'
        : members.length
          ? `G${id} (${members.length}): ${heroGroupMemberNames(members)}`
          : `G${id}: keine Mitglieder (Feld 1–4 in der Kampfliste oder Rechtsklick auf Token)`
      btn.disabled = id > 0 && members.length === 0
      btn.setAttribute('aria-pressed', id === group ? 'true' : 'false')
    }
  }

  function select(id) {
    if (id === group) return
    group = id
    paint()
    onChange()
  }

  return {
    el: root,
    /** Beim Öffnen: zurück auf H; `visible` ist beim Bearbeiten false. */
    async open(visible) {
      group = 0
      items = []
      root.hidden = !visible || !isGmSync()
      paint()
      if (root.hidden) return
      try {
        items = await OBR.scene.items.getItems()
      } catch {
        items = []
      }
      paint()
    },
    group: () => group,
    members: () => (group ? heroGroupMembers(items, group) : []),
  }
}

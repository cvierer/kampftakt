/**
 * Eingebettete Gruppenwahl im Rechtsklick-Menü (group.html).
 * Ein Klick schaltet die Gruppe für alle markierten Kämpfer ein oder aus.
 */
import './groupMenu.css'
import OBR from '@owlbear-rodeo/sdk'
import { el } from './dom.js'
import { HERO_GROUP_IDS, readHeroGroups, toggleHeroGroup } from './heroGroups.js'
import { TRACKER_ITEM_META_KEY } from './participants.js'

/**
 * @param {HTMLElement} host
 * @param {import('@owlbear-rodeo/sdk').Item[]} items markierte Token
 */
export function mountGroupMenu(host, items) {
  const tracked = items.filter((item) => item.metadata?.[TRACKER_ITEM_META_KEY])
  const ids = tracked.map((item) => item.id)
  let groups = tracked.map((item) => readHeroGroups(item.metadata[TRACKER_ITEM_META_KEY]))
  /* Markiert ist, was alle ausgewählten Kämpfer haben. */
  const allHave = (id) => groups.length > 0 && groups.every((list) => list.includes(id))

  const buttons = [...HERO_GROUP_IDS, 0].map((id) => {
    const btn = el('button', {
      type: 'button',
      className: 'kampf-group__btn',
      textContent: id ? `G${id}` : 'keine',
      title: id ? `Gruppe ${id} ein/aus` : 'Aus allen Gruppen nehmen',
      onclick: async () => {
        const remove = allHave(id)
        groups = groups.map((list) =>
          !id ? [] : remove ? list.filter((g) => g !== id) : [...new Set([...list, id])]
        )
        paint()
        await toggleHeroGroup(ids, id)
        paint()
      },
    })
    btn.dataset.group = String(id)
    return btn
  })

  function paint() {
    for (const btn of buttons) {
      const id = Number(btn.dataset.group)
      const on = id ? allHave(id) : groups.every((list) => list.length === 0)
      btn.setAttribute('aria-pressed', on ? 'true' : 'false')
    }
  }

  paint()
  host.replaceChildren(el(
      'div',
      { className: 'kampf-group' },
      el('span', { className: 'kampf-group__label', textContent: 'Gruppe' }),
      ...buttons
    ))
}

if (OBR.isAvailable) {
  OBR.onReady(async () => {
    const ids = (await OBR.player.getSelection()) ?? []
    mountGroupMenu(
      document.querySelector('#group-root'),
      ids.length > 0 ? await OBR.scene.items.getItems(ids) : []
    )
  })
}

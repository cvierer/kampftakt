/**
 * 2×2-Feld G1–G4 am Anfang der Heldenzeile (nur Spielleitung).
 */
import { el } from './dom.js'
import { HERO_GROUP_IDS, readHeroGroups, toggleHeroGroup } from './heroGroups.js'

/**
 * @param {string} itemId
 * @param {Record<string, unknown> | undefined} meta
 */
export function createHeroGroupGrid(itemId, meta) {
  const active = readHeroGroups(meta)
  const buttons = HERO_GROUP_IDS.map((id) => {
    const btn = el('button', {
      type: 'button',
      className: 'init-group-grid__btn',
      textContent: String(id),
      title: `Gruppe ${id} ein/aus`,
      onclick: (e) => {
        e.preventDefault()
        e.stopPropagation()
        /* Sofort zeigen; das Neuzeichnen der Liste bestätigt den Stand. */
        btn.setAttribute(
          'aria-pressed',
          btn.getAttribute('aria-pressed') === 'true' ? 'false' : 'true'
        )
        void toggleHeroGroup([itemId], id)
      },
      ondblclick: (e) => e.stopPropagation(),
    })
    btn.dataset.group = String(id)
    btn.setAttribute('aria-pressed', active.includes(id) ? 'true' : 'false')
    return btn
  })
  return el('div', { className: 'init-group-grid' }, ...buttons)
}

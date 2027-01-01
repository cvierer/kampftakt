/**
 * Angedockter Heldenbereich über der Kampfliste: Titelzeile (Heldenname +
 * Kampf-Navigation) und darunter der Heldenblock genau eines Helden.
 */
import {
  HERO_EXPAND_BODY_FLUSH,
  HERO_EXPAND_BODY_NAV_SYNC,
  HERO_EXPAND_BODY_SYNC,
  HERO_EXPAND_HAS_PENDING_INPUT,
} from './heroExMetaKeys.js'
import { mountHeroExpandBlock } from './iniModMeta.js'
import { TRACKER_ITEM_META_KEY } from './participants.js'

export const HERO_DOCK_ID = 'kampf-hero-dock'

/** Vorhandenen Bereich nutzen; ohne App-Gerüst (Tests) einen anlegen. */
export function ensureHeroDockElement() {
  const existing = document.getElementById(HERO_DOCK_ID)
  if (existing) return existing
  const dock = document.createElement('div')
  dock.id = HERO_DOCK_ID
  dock.className = 'kampf-hero-dock'
  document.body.appendChild(dock)
  return dock
}

function ensureChild(parent, className, tag = 'div') {
  let child = parent.querySelector(`.${className}`)
  if (!child) {
    child = document.createElement(tag)
    child.className = className
    parent.appendChild(child)
  }
  return child
}

/**
 * @param {{
 *   canEdit: (item: any) => boolean,
 *   getName: (item: any) => string,
 *   paintTitle: (titleEl: HTMLElement, meta: any) => void,
 *   buildLeadButtons: (id: string, name: string, item: any, canEdit: boolean) => HTMLElement[],
 * }} deps
 */
export function createHeroDock({ canEdit, getName, paintTitle, buildLeadButtons }) {
  const root = ensureHeroDockElement()
  const bar = ensureChild(root, 'kampf-hero-dock__bar')
  let title = bar.querySelector('.kampf-hero-dock__title')
  if (!title) {
    title = document.createElement('span')
    title.className = 'kampf-hero-dock__title'
    bar.prepend(title)
  }
  let toggle = bar.querySelector('.kampf-hero-dock__toggle')
  if (!toggle) {
    toggle = document.createElement('button')
    toggle.type = 'button'
    const chev = document.createElement('span')
    chev.className = 'init-row-expand-chev'
    chev.setAttribute('aria-hidden', 'true')
    toggle.appendChild(chev)
    bar.prepend(toggle)
  }
  toggle.className = 'init-row-expand-toggle kampf-hero-dock__toggle'
  toggle.hidden = true
  const panel = ensureChild(root, 'kampf-hero-dock__panel')
  panel.classList.add('init-row-extra-panel', 'init-row-extra-panel--has-hero-ex')
  panel.hidden = true

  /** @type {string | null} */
  let heroId = null
  /** @type {any} */
  let body = null
  let bodyHeroId = null
  /* Eingeklappt: Name bleibt stehen, der Heldenblock ist abgebaut. */
  let collapsed = false

  const paintToggle = () => {
    const label = collapsed ? 'Heldenwerte aufklappen' : 'Heldenwerte einklappen'
    toggle.hidden = !heroId
    toggle.title = label
    toggle.setAttribute('aria-label', label)
    toggle.setAttribute('aria-expanded', collapsed ? 'false' : 'true')
    toggle.classList.toggle('init-row-expand-toggle--open', !collapsed)
  }

  const flush = async () => {
    if (!body?.[HERO_EXPAND_HAS_PENDING_INPUT]) return
    try {
      await body[HERO_EXPAND_BODY_FLUSH]?.()
    } catch (err) {
      console.warn('[kampftakt] hero expand flush failed', err)
    }
  }

  const disposeBody = () => {
    if (!body) return
    /* Flush startet synchron, solange der Block noch im DOM hängt. */
    void flush()
    body.__v4krLogUnsub?.()
    body.__v4MalusPollClear?.()
    body.remove()
    body = null
    bodyHeroId = null
  }

  const hide = () => {
    disposeBody()
    heroId = null
    paintToggle()
    title.textContent = ''
    title.removeAttribute('title')
    panel.hidden = true
    root.classList.remove('kampf-hero-dock--open')
  }

  /**
   * Zeigt `id` an bzw. zieht den offenen Block nach.
   * @returns {boolean} false, wenn der Held fehlt oder nicht bearbeitbar ist
   */
  const show = (id, items) => {
    const item = items?.find((i) => i.id === id)
    const meta = item?.metadata?.[TRACKER_ITEM_META_KEY]
    if (!meta || !canEdit(item)) {
      if (id === heroId) hide()
      return false
    }
    if (bodyHeroId !== id) disposeBody()
    heroId = id
    const name = getName(item)
    title.textContent = name
    title.title = name
    paintTitle(title, meta)
    paintToggle()
    panel.hidden = collapsed
    root.classList.add('kampf-hero-dock--open')
    if (collapsed) {
      disposeBody()
      return true
    }

    const editable = canEdit(item)
    if (
      body?.querySelector('.init-hero-ex') &&
      body[HERO_EXPAND_BODY_SYNC]?.(meta, editable) === true
    ) {
      return true
    }
    if (!body) {
      body = document.createElement('div')
      body.className = 'init-row-extra-panel__body'
      bodyHeroId = id
      panel.appendChild(body)
    }
    try {
      mountHeroExpandBlock(body, {
        itemId: id,
        meta,
        canEdit: editable,
        leadButtons: buildLeadButtons(id, name, item, editable),
        displayName: name,
      })
    } catch (err) {
      console.error('[kampftakt] mountHeroExpandBlock failed', id, name, err)
      const errNote = document.createElement('div')
      errNote.className = 'init-row-extra-panel__mount-error'
      errNote.textContent =
        'Heldenblock konnte nicht geladen werden (Details in der Konsole).'
      body.replaceChildren(errNote)
    }
    return true
  }

  return {
    root,
    panel,
    get heroId() {
      return heroId
    },
    toggle,
    get collapsed() {
      return collapsed
    },
    /** Held wählen und aufklappen. */
    open(id, items) {
      collapsed = false
      return show(id, items)
    },
    toggleCollapsed(items) {
      if (!heroId) return
      collapsed = !collapsed
      show(heroId, items)
    },
    /** Anzeigen, ohne den Ein-/Aufgeklappt-Zustand zu ändern. */
    show,
    hide,
    flush,
    refresh(items) {
      if (heroId) show(heroId, items)
    },
    /** Navigations-AT-Erschwernis ohne Listen-Render nachziehen. */
    syncNav(items) {
      const item = items?.find((i) => i.id === heroId)
      body?.[HERO_EXPAND_BODY_NAV_SYNC]?.(item?.metadata?.[TRACKER_ITEM_META_KEY])
    },
  }
}

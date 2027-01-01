/**
 * Auswahl-UI für Kämpfer-Vorlagen (Kontextmenü-Popover und Helden-Einstellungen).
 */
import './heroTemplatePicker.css'
import { el } from './dom.js'
import { HERO_EX_TEMPLATE } from './heroExMetaKeys.js'
import { applyHeroTemplate } from './heroTemplateApply.js'
import {
  HERO_TEMPLATES,
  normalizeTemplateSearch,
  searchTemplates,
} from './heroTemplates.js'
import { buildOwnTemplateBar, ownTemplateEntries } from './ownTemplateBar.js'
import { templateLabel } from './heroTemplateSearchTerms.js'
import { getTokenListDisplayName, TRACKER_ITEM_META_KEY } from './participants.js'

const RECENT_KEY = 'kampftakt.recentTemplates'

function readRecent() {
  try {
    const list = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]')
    return Array.isArray(list)
      ? list.filter((name) => findEntry(name))
      : []
  } catch {
    return []
  }
}

const allTemplates = () => [...ownTemplateEntries(), ...HERO_TEMPLATES]
const findEntry = (name) => allTemplates().find((t) => t.name === name)
const labelOf = (name) =>
  name.startsWith('own:') ? `★ ${name.slice(4)}` : templateLabel(name)

function rememberRecent(name) {
  try {
    const list = [name, ...readRecent().filter((n) => n !== name)].slice(0, 3)
    localStorage.setItem(RECENT_KEY, JSON.stringify(list))
  } catch {
    /* ohne Speicher keine „Zuletzt“-Liste */
  }
}

/** Gemeinsame Vorlage aller Token, sonst leer. */
function commonTemplate(items) {
  const names = items.map((item) => item?.metadata?.[TRACKER_ITEM_META_KEY]?.[HERO_EX_TEMPLATE])
  return names.every((name) => name === names[0]) ? (names[0] ?? '') : ''
}

/**
 * @param {HTMLElement} host
 * @param {{ items: any[], onClose?: () => void }} opts
 */
export function mountTemplatePicker(host, { items, onClose }) {
  const ids = items.map((item) => item.id)
  const firstName = items[0] ? getTokenListDisplayName(items[0]) : ''
  let applied = commonTemplate(items)
  let selected = ''
  let busy = false
  let undo = null

  const title = el('h2', {
    className: 'kampf-tpl__title',
    textContent: ids.length === 1 ? `Vorlage für ${firstName}` : `Vorlage für ${ids.length} Token`,
  })
  const search = el('input', {
    type: 'search',
    className: 'kampf-tpl__search',
    placeholder: 'Suchen …',
    autocomplete: 'off',
    ariaLabel: 'Vorlage suchen',
  })
  const fresh = el('input', { type: 'checkbox', checked: true })
  const recentHost = el('div', { className: 'kampf-tpl__recent' })
  const list = el('div', { className: 'kampf-tpl__list' })
  const status = el('span', { className: 'kampf-tpl__status', role: 'status' })
  const undoBtn = el('button', {
    type: 'button',
    className: 'kampf-tpl__button',
    textContent: 'Rückgängig',
    hidden: true,
  })

  async function choose(name) {
    if (busy || ids.length === 0) return
    busy = true
    status.textContent = 'Wird angewendet …'
    try {
      const result = await applyHeroTemplate(ids, name, { fresh: fresh.checked })
      const previous = applied
      undo = async () => {
        await result.undo()
        applied = previous
        markOptions()
      }
      if (result.count > 0) applied = name
      selected = ''
      rememberRecent(name)
      renderRecent()
      markOptions()
      status.textContent = `✓ ${labelOf(name)} auf ${result.count} Token angewendet`
      undoBtn.hidden = result.count === 0
    } catch (err) {
      console.error('[kampftakt] template apply failed', err)
      status.textContent = 'Anwenden fehlgeschlagen.'
    } finally {
      busy = false
    }
  }

  function markOption(button) {
    const name = button.dataset.template
    button.classList.toggle('is-selected', name === selected)
    button.classList.toggle('is-applied', name === applied)
    button.title =
      name === applied ? 'Übernommen. Doppelklick übernimmt erneut.' : 'Doppelklick zum Übernehmen'
  }

  // Nur Klassen ändern: ein Neuaufbau würde den Doppelklick verschlucken.
  function markOptions() {
    host.querySelectorAll('[data-template]').forEach(markOption)
  }

  function option(template, className) {
    const { le, at, pa } = template.values
    const gw = template.gw ? ` · GW ${template.gw}` : ''
    const button = el(
      'button',
      { type: 'button', className },
      el('span', { textContent: labelOf(template.name) }),
      el('span', { className: 'kampf-tpl__meta', textContent: `LE ${le} · ${at}/${pa}${gw}` })
    )
    button.dataset.template = template.name
    button.addEventListener('click', () => {
      selected = template.name
      markOptions()
      status.textContent = `${labelOf(template.name)}: Doppelklick zum Übernehmen`
    })
    button.addEventListener('dblclick', () => void choose(template.name))
    button.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return
      e.preventDefault()
      void choose(template.name)
    })
    markOption(button)
    return button
  }

  function renderList() {
    const q = normalizeTemplateSearch(search.value)
    const own = ownTemplateEntries().filter((t) =>
      normalizeTemplateSearch(t.name.slice(4)).includes(q)
    )
    const hits = [...own, ...searchTemplates(search.value, firstName)]
    list.replaceChildren(...hits.map((t) => option(t, 'kampf-tpl__option')))
  }

  function renderRecent() {
    recentHost.replaceChildren(
      ...readRecent().map((name) =>
        option(findEntry(name), 'kampf-tpl__chip')
      )
    )
  }

  search.addEventListener('input', renderList)
  search.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return
    const target = list.querySelector('.is-selected') ?? list.querySelector('[data-template]')
    if (target instanceof HTMLElement) void choose(target.dataset.template)
  })
  undoBtn.addEventListener('click', async () => {
    if (!undo || busy) return
    busy = true
    try {
      await undo()
      undo = null
      undoBtn.hidden = true
      status.textContent = 'Rückgängig gemacht'
    } finally {
      busy = false
    }
  })

  const closeBtn = el('button', {
    type: 'button',
    className: 'kampf-tpl__button',
    textContent: 'Schließen',
  })
  closeBtn.addEventListener('click', () => onClose?.())

  host.replaceChildren(
    el(
      'div',
      { className: 'kampf-tpl' },
      title,
      search,
      recentHost,
      list,
      buildOwnTemplateBar({
        items,
        selected: () => selected || applied,
        refresh: () => {
          renderRecent()
          renderList()
        },
        say: (text) => (status.textContent = text),
      }),
      el(
        'label',
        {
          className: 'kampf-tpl__fresh',
          title: 'Setzt LE und AE voll und löscht Wunden und Modifikatoren.',
        },
        fresh,
        ' als frischen Kämpfer mit vollen LE einsetzen'
      ),
      el('div', { className: 'kampf-tpl__footer' }, status, undoBtn, closeBtn)
    )
  )
  renderRecent()
  renderList()
  search.focus()
}

/**
 * Auswahl als Dialog innerhalb der Kampfliste.
 *
 * @param {{ items: any[] }} opts
 */
export function openTemplateDialog(opts) {
  const panel = el('div', { className: 'kampf-tpl-dialog__panel', role: 'dialog' })
  const backdrop = el('div', { className: 'kampf-tpl-dialog' }, panel)
  const close = () => backdrop.remove()
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close()
  })
  document.body.appendChild(backdrop)
  mountTemplatePicker(panel, { ...opts, onClose: close })
}

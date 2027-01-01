/**
 * Mod-Vorlagen im Mod-Fenster: Lade-Knopf und Auswahlliste mit Suche.
 * Die Auswahl füllt nur das Fenster; angelegt wird erst mit „Anlegen“.
 */
import { el } from './dom.js'
import { MOD_FIELD_LABEL } from './heroExMods.js'
import { MOD_TEMPLATES } from './modTemplateData.js'

const LOAD_ICON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v11m-5-5 5 5 5-5M4 16v4h16v-4"/></svg>'

/** @param {import('./modTemplateData.js').ModTemplateRow} row */
function rowText(row) {
  const label = MOD_FIELD_LABEL[row.field] || row.field
  if (row.delta === undefined) return `${label} ?`
  if (row.absolute) return `${label} =${row.delta}`
  return `${label} ${row.delta > 0 ? '+' : '−'}${Math.abs(row.delta)}`
}

/** @param {{ onPick: (template: import('./modTemplateData.js').ModTemplate) => void }} opts */
export function createModTemplatePicker({ onPick }) {
  const button = el('button', {
    type: 'button',
    className: 'kampf-mod-tpl__btn',
    title: 'Mod-Vorlage laden',
    innerHTML: LOAD_ICON,
    onclick: (e) => {
      e.preventDefault()
      e.stopPropagation()
      setOpen(panel.hidden)
    },
  })
  button.setAttribute('aria-label', 'Mod-Vorlage laden')
  button.setAttribute('aria-expanded', 'false')

  const search = el('input', {
    type: 'text',
    className: 'kampf-mod-tpl__search',
    placeholder: 'Vorlage suchen…',
    autocomplete: 'off',
    spellcheck: false,
    oninput: () => renderList(),
  })
  search.setAttribute('aria-label', 'Vorlage suchen')
  const list = el('div', { className: 'kampf-mod-tpl__list' })
  const panel = el('div', { className: 'kampf-mod-tpl', hidden: true }, search, list)

  function option(template) {
    const values = template.rows.map(rowText).join(', ')
    const btn = el(
      'button',
      {
        type: 'button',
        className: 'kampf-mod-tpl__option',
        title: template.hint || values,
        onclick: (e) => {
          e.preventDefault()
          e.stopPropagation()
          setOpen(false)
          onPick(template)
        },
      },
      el('span', { className: 'kampf-mod-tpl__title', textContent: template.title }),
      el('span', { className: 'kampf-mod-tpl__values', textContent: values })
    )
    btn.dataset.template = template.name
    return btn
  }

  function renderList() {
    const q = search.value.trim().toLowerCase()
    let group = ''
    const nodes = []
    for (const template of MOD_TEMPLATES) {
      const haystack = `${template.group} ${template.title} ${template.name}`
      if (q && !haystack.toLowerCase().includes(q)) continue
      if (template.group !== group) {
        group = template.group
        nodes.push(el('div', { className: 'kampf-mod-tpl__group', textContent: group }))
      }
      nodes.push(option(template))
    }
    if (!nodes.length) {
      nodes.push(el('div', { className: 'kampf-mod-tpl__group', textContent: 'Nichts gefunden' }))
    }
    list.replaceChildren(...nodes)
  }

  const listeners = new Set()

  function setOpen(open) {
    panel.hidden = !open
    button.setAttribute('aria-expanded', open ? 'true' : 'false')
    for (const fn of listeners) fn(open)
    if (!open) return
    search.value = ''
    renderList()
    search.focus({ preventScroll: true })
  }

  return {
    button,
    panel,
    isOpen: () => !panel.hidden,
    close: () => setOpen(false),
    /** @param {(open: boolean) => void} fn */
    onToggle: (fn) => listeners.add(fn),
  }
}

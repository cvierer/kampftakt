/**
 * Gemeinsame Fenster für Export (Datei oder Text) und Import.
 * Eigenes CSS, damit es auch im Vorlagen-Popover funktioniert.
 */
import './dataTransfer.css'
import { el } from './dom.js'
import { MAX_FILE_CHARS } from './dataFile.js'

export function button(textContent, onclick) {
  return el('button', { type: 'button', className: 'kampf-io__button', textContent, onclick })
}

/** Leeres Fenster mit Titel und „Schließen“. */
export function openIoDialog(title, ...children) {
  const status = el('p', { className: 'kampf-io__status', role: 'status' })
  const panel = el('div', { className: 'kampf-io__panel', role: 'dialog' })
  const backdrop = el('div', { className: 'kampf-io' }, panel)
  const close = () => backdrop.remove()
  panel.append(
    el('h2', { className: 'kampf-io__title', textContent: title }),
    ...children,
    status,
    button('Schließen', close)
  )
  document.body.appendChild(backdrop)
  return { panel, close, say: (text) => (status.textContent = text) }
}

export function openExportDialog({ title, filename, text }) {
  const area = el('textarea', { className: 'kampf-io__text', readOnly: true, value: text })
  const save = button('Als Datei speichern', () => {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
    const link = el('a', { href: url, download: filename })
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 10000)
    dialog.say('Download gestartet. Kommt keine Datei an: „Text kopieren“ nutzen.')
  })
  const copy = button('Text kopieren', async () => {
    area.select()
    try {
      await navigator.clipboard.writeText(text)
      dialog.say('Kopiert. In eine Textdatei einfügen und speichern.')
    } catch {
      dialog.say('Bitte den markierten Text mit Strg+C kopieren.')
    }
  })
  const dialog = openIoDialog(title, save, copy, area)
}

/**
 * @param {{ title: string, extra?: Node[], onText: (text: string, dialog: ReturnType<typeof openIoDialog>) => void }} opts
 */
export function openImportDialog({ title, extra = [], onText }) {
  const run = (text) => {
    try {
      onText(text, dialog)
    } catch (err) {
      dialog.say(err.message)
    }
  }
  const file = el('input', { type: 'file', accept: '.json,application/json,text/plain' })
  file.addEventListener('change', async () => {
    const [picked] = file.files ?? []
    if (!picked) return
    if (picked.size > MAX_FILE_CHARS) dialog.say('Die Datei ist zu groß.')
    else run(await picked.text())
    file.value = ''
  })
  const area = el('textarea', {
    className: 'kampf-io__text',
    placeholder: '… oder den Text hier einfügen',
  })
  const dialog = openIoDialog(
    title,
    ...extra,
    file,
    area,
    button('Eingefügten Text laden', () => run(area.value))
  )
  return dialog
}

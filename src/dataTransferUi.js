/**
 * Gemeinsame Bausteine der Fenster zum Sichern und Laden.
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

export function downloadText(filename, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const link = el('a', { href: url, download: filename })
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}

/**
 * Dateiauswahl (mehrere möglich) und Textfeld.
 *
 * @param {{ onText: (text: string) => void, onError: (message: string) => void }} opts
 * @returns {Node[]}
 */
export function importControls({ onText, onError }) {
  const run = (text, source) => {
    try {
      onText(text)
    } catch (err) {
      onError(source ? `${source}: ${err.message}` : err.message)
    }
  }
  const file = el('input', {
    type: 'file',
    accept: '.json,application/json,text/plain',
    multiple: true,
  })
  file.addEventListener('change', async () => {
    for (const picked of Array.from(file.files ?? [])) {
      if (picked.size > MAX_FILE_CHARS) onError(`${picked.name}: Die Datei ist zu groß.`)
      else run(await picked.text(), picked.name)
    }
    file.value = ''
  })
  const area = el('textarea', {
    className: 'kampf-io__text',
    placeholder: '… oder den Text hier einfügen',
  })
  return [file, area, button('Eingefügten Text laden', () => run(area.value))]
}

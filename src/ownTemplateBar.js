/**
 * Leiste für eigene Vorlagen in der Vorlagen-Auswahl.
 */
import OBR from '@owlbear-rodeo/sdk'
import { buildDataFile, MAX_NAME_LEN, parseDataFile } from './dataFile.js'
import { button, openExportDialog, openImportDialog, openIoDialog } from './dataTransferUi.js'
import { el } from './dom.js'
import {
  deleteOwnTemplate,
  findOwnTemplate,
  importOwnTemplates,
  readOwnTemplates,
  saveOwnTemplate,
} from './ownTemplates.js'
import { getTokenListDisplayName, TRACKER_ITEM_META_KEY } from './participants.js'

/** Eigene Vorlagen in der Form, die die Auswahlliste erwartet. */
export function ownTemplateEntries() {
  return readOwnTemplates().map((t) => ({
    name: `own:${t.name}`,
    values: {
      le: t.data.heroExLeMax ?? '–',
      at: t.data.heroExAt ?? '–',
      pa: t.data.heroExPa ?? '–',
    },
    gw: t.data.heroExGw,
  }))
}

function openSaveDialog(item, { refresh, say }) {
  const input = el('input', {
    className: 'kampf-io__text',
    style: 'min-height:0',
    maxLength: MAX_NAME_LEN,
    value: getTokenListDisplayName(item),
  })
  const save = button('Speichern', async () => {
    try {
      const name = input.value.trim()
      if (findOwnTemplate(name) && save.dataset.confirm !== name) {
        save.dataset.confirm = name
        return dialog.say('Name schon vergeben. Noch einmal „Speichern“ ersetzt die Vorlage.')
      }
      const [fresh] = await OBR.scene.items.getItems([item.id])
      const meta = fresh?.metadata?.[TRACKER_ITEM_META_KEY]
      if (!meta) return dialog.say('Dieser Token hat noch keine Werte.')
      say(`Eigene Vorlage „${saveOwnTemplate(name, meta)}“ gespeichert.`)
      dialog.close()
      refresh()
    } catch (err) {
      dialog.say(err.message)
    }
  })
  const dialog = openIoDialog('Aus Token speichern', input, save)
}

function openTemplateImport({ refresh, say }) {
  const conflict = el(
    'select',
    {},
    el('option', { value: 'keep', textContent: 'beide behalten' }),
    el('option', { value: 'replace', textContent: 'vorhandene ersetzen' }),
    el('option', { value: 'skip', textContent: 'überspringen' })
  )
  openImportDialog({
    title: 'Eigene Vorlagen importieren',
    extra: [el('label', { className: 'kampf-io__row' }, 'Bei gleichem Namen:', conflict)],
    onText: (text, dialog) => {
      const count = importOwnTemplates(parseDataFile(text, 'templates'), conflict.value)
      say(`${count} Vorlage(n) importiert.`)
      dialog.close()
      refresh()
    },
  })
}

/**
 * @param {{ items: any[], selected: () => string, refresh: () => void, say: (text: string) => void }} opts
 */
export function buildOwnTemplateBar(opts) {
  const { items, selected, refresh, say } = opts
  const save = button('Aus Token speichern', () => openSaveDialog(items[0], opts))
  save.disabled = items.length !== 1
  const remove = button('Löschen', () => {
    const id = selected()
    if (!id.startsWith('own:')) return say('Zum Löschen eine eigene Vorlage (★) anklicken.')
    if (remove.dataset.confirm !== id) {
      remove.dataset.confirm = id
      return say('Noch einmal „Löschen“ zum Bestätigen.')
    }
    try {
      deleteOwnTemplate(id.slice(4))
      say('Vorlage gelöscht.')
      refresh()
    } catch (err) {
      say(err.message)
    }
  })
  const exportAll = button('Exportieren', () => {
    const entries = readOwnTemplates()
    if (entries.length === 0) return say('Noch keine eigenen Vorlagen.')
    openExportDialog({
      title: 'Eigene Vorlagen exportieren',
      filename: 'vorlagen.json',
      text: buildDataFile('templates', entries),
    })
  })
  return el(
    'div',
    { className: 'kampf-tpl__recent' },
    save,
    button('Importieren', () => openTemplateImport({ refresh, say })),
    exportAll,
    remove
  )
}

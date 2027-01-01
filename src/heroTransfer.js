/**
 * Helden sichern und laden (nur Spielleitung): Fenster und Schreibvorgang.
 */
import OBR from '@owlbear-rodeo/sdk'
import { getCombat } from './combatRoom.js'
import { newTrackerMeta } from './contextMenu.js'
import { buildDataFile, parseDataFile } from './dataFile.js'
import { button, downloadText, importControls, openIoDialog } from './dataTransferUi.js'
import { el } from './dom.js'
import { isGmSync } from './editAccess.js'
import { refreshAutoBundlesForItem } from './heroAutoMods.js'
import { applyHeroData, sanitizeHeroData } from './heroData.js'
import { HERO_EX_REV } from './heroExMetaKeys.js'
import { getTokenListDisplayName, TRACKER_ITEM_META_KEY } from './participants.js'
import { deleteSavedHeroes, readSavedHeroes, saveHeroes, uniqueNames } from './savedHeroes.js'

const metaOf = (item) => item?.metadata?.[TRACKER_ITEM_META_KEY]

const fileName = (name) => `held-${name.replace(/[\\/:*?"<>|]+/g, '_')}.json`

/** Merkt jeden Helden im Browser und bietet je Held eine Datei an. */
export function exportHeroes(items) {
  if (!isGmSync()) return
  const entries = uniqueNames(
    items
      .filter((item) => metaOf(item))
      .map((item) => ({
        name: getTokenListDisplayName(item),
        data: sanitizeHeroData(metaOf(item)),
      }))
  )
  let message = 'Noch keine Helden mit Werten gefunden.'
  if (entries.length > 0) {
    try {
      saveHeroes(entries)
      message = `✓ ${entries.length} Held(en) auf diesem Gerät gesichert. Dateien sind eine zusätzliche Sicherheitskopie.`
    } catch (err) {
      message = err.message
    }
  }
  const area = el('textarea', { className: 'kampf-io__text', readOnly: true, hidden: true })
  const textOf = (entry) => buildDataFile('heroes', [entry])
  const download = (entry) => downloadText(fileName(entry.name), textOf(entry))
  const copy = async (entry) => {
    area.value = textOf(entry)
    area.hidden = false
    area.select()
    try {
      await navigator.clipboard.writeText(area.value)
      dialog.say(`${entry.name} kopiert. In eine Textdatei einfügen und speichern.`)
    } catch {
      dialog.say('Bitte den markierten Text mit Strg+C kopieren.')
    }
  }
  const rows = entries.map((entry) =>
    el(
      'div',
      { className: 'kampf-io__row' },
      el('span', { textContent: entry.name }),
      button('Datei', () => download(entry)),
      button('Text kopieren', () => copy(entry))
    )
  )
  const all = entries.length > 1 ? [button('Alle als Dateien', () => entries.forEach(download))] : []
  const dialog = openIoDialog('Helden sichern', ...rows, ...all, area)
  dialog.say(message)
}

/**
 * @param {{ entry: { data: Record<string, unknown> }, itemId: string }[]} pairs
 * @returns {Promise<() => Promise<void>>} Rückgängig
 */
export async function writeHeroes(pairs, { withState }) {
  if (!isGmSync()) throw new Error('Helden laden kann nur die Spielleitung.')
  if (getCombat().started) throw new Error('Bitte zuerst den laufenden Kampf beenden.')
  const ids = pairs.map((p) => p.itemId)
  const items = await OBR.scene.items.getItems(ids)
  const before = new Map(items.map((item) => [item.id, metaOf(item)]))
  const data = new Map(pairs.map((p) => [p.itemId, p.entry.data]))
  await OBR.scene.items.updateItems(ids, (drafts) => {
    for (const d of drafts) {
      d.metadata[TRACKER_ITEM_META_KEY] ??= newTrackerMeta()
      applyHeroData(d.metadata[TRACKER_ITEM_META_KEY], data.get(d.id), { withState })
    }
  })
  for (const id of ids) await refreshAutoBundlesForItem(id)

  return async () => {
    await OBR.scene.items.updateItems(ids, (drafts) => {
      for (const d of drafts) {
        const previous = before.get(d.id)
        const rev = Number(metaOf(d)?.[HERO_EX_REV]) || 0
        if (!previous) delete d.metadata[TRACKER_ITEM_META_KEY]
        else d.metadata[TRACKER_ITEM_META_KEY] = { ...previous, [HERO_EX_REV]: rev + 1 }
      }
    })
  }
}

/** Zuordnung Datei-Held → Token bestätigen. */
export function openMappingDialog(entries, tokens) {
  const single = entries.length === 1 && tokens.length === 1
  const rows = entries.map((entry) => {
    const select = el(
      'select',
      {},
      el('option', { value: '', textContent: '— nicht laden —' }),
      ...tokens.map((t) => el('option', { value: t.id, textContent: getTokenListDisplayName(t) }))
    )
    const match = tokens.find((t) => getTokenListDisplayName(t) === entry.name)
    select.value = match?.id ?? (single ? tokens[0].id : '')
    return { entry, select }
  })
  const withState = el('input', { type: 'checkbox', checked: true })
  let undo = null

  const load = button('Laden', async () => {
    const pairs = rows
      .filter((r) => r.select.value)
      .map((r) => ({ entry: r.entry, itemId: r.select.value }))
    if (pairs.length === 0) return dialog.say('Kein Token ausgewählt.')
    if (new Set(pairs.map((p) => p.itemId)).size !== pairs.length) {
      return dialog.say('Ein Token ist doppelt gewählt.')
    }
    load.disabled = true
    try {
      undo = await writeHeroes(pairs, { withState: withState.checked })
      undoButton.hidden = false
      dialog.say(`✓ ${pairs.length} Held(en) geladen.`)
    } catch (err) {
      dialog.say(err.message)
    } finally {
      load.disabled = false
    }
  })
  const undoButton = button('Rückgängig', async () => {
    await undo?.()
    undo = null
    undoButton.hidden = true
    dialog.say('Rückgängig gemacht.')
  })
  undoButton.hidden = true

  const dialog = openIoDialog(
    'Helden zuordnen',
    ...rows.map((r) =>
      el('label', { className: 'kampf-io__row' }, el('span', { textContent: r.entry.name }), r.select)
    ),
    el('label', {}, withState, ' LE, Wunden und Mods übernehmen'),
    load,
    undoButton
  )
}

/** Auswahl aus den gesicherten Helden oder aus Dateien, danach die Zuordnung. */
function openLoadDialog(tokens, title) {
  const tokenNames = new Set(tokens.map(getTokenListDisplayName))
  const saved = readSavedHeroes().map((entry) => ({
    entry,
    box: el('input', { type: 'checkbox', checked: tokenNames.has(entry.name) }),
  }))
  const chosen = () => saved.filter((r) => r.box.checked)
  const proceed = (entries) => {
    dialog.close()
    openMappingDialog(entries, tokens)
  }
  const rows = saved.map((r) =>
    el('label', {}, r.box, ` ${r.entry.name}`)
  )
  const load = button('Ausgewählte laden', () => {
    const entries = chosen().map((r) => r.entry)
    if (entries.length === 0) return dialog.say('Keinen Helden ausgewählt.')
    proceed(entries)
  })
  const remove = button('Ausgewählte löschen', () => {
    const names = chosen().map((r) => r.entry.name)
    if (names.length === 0) return dialog.say('Keinen Helden ausgewählt.')
    if (remove.dataset.confirm !== names.join()) {
      remove.dataset.confirm = names.join()
      return dialog.say(`${names.join(', ')}: noch einmal „Ausgewählte löschen“ zum Bestätigen.`)
    }
    try {
      deleteSavedHeroes(names)
      dialog.close()
      openLoadDialog(tokens, title)
    } catch (err) {
      dialog.say(err.message)
    }
  })

  /* Mehrere Dateien nacheinander lesen, dann gemeinsam zuordnen. */
  const fromFiles = []
  const controls = importControls({
    onText: (text) => {
      fromFiles.push(...parseDataFile(text, 'heroes'))
      if (fromFiles.length > 0) next.hidden = false
      dialog.say(`Gelesen: ${fromFiles.map((e) => e.name).join(', ')}`)
    },
    onError: (message) => dialog.say(message),
  })
  const next = button('Gelesene Helden zuordnen', () => proceed(fromFiles))
  next.hidden = true

  const dialog = openIoDialog(
    title,
    ...(saved.length > 0
      ? [...rows, load, remove]
      : [el('p', { textContent: 'Auf diesem Gerät ist noch kein Held gesichert.' })]),
    el('p', { textContent: 'Aus Datei:' }),
    ...controls,
    next
  )
}

/** @param {{ onlyItemId?: string }} [opts] */
export async function importHeroes({ onlyItemId } = {}) {
  if (!isGmSync()) return
  const tokens = (await OBR.scene.items.getItems((item) => item.layer === 'CHARACTER')).filter(
    (item) => !onlyItemId || item.id === onlyItemId
  )
  openLoadDialog(tokens, onlyItemId ? 'Held laden' : 'Helden laden')
}

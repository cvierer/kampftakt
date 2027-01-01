/**
 * Helden sichern und laden (nur Spielleitung): Fenster und Schreibvorgang.
 */
import OBR from '@owlbear-rodeo/sdk'
import { getCombat } from './combatRoom.js'
import { newTrackerMeta } from './contextMenu.js'
import { buildDataFile, parseDataFile } from './dataFile.js'
import { button, openExportDialog, openImportDialog, openIoDialog } from './dataTransferUi.js'
import { el } from './dom.js'
import { isGmSync } from './editAccess.js'
import { refreshAutoBundlesForItem } from './heroAutoMods.js'
import { applyHeroData, sanitizeHeroData } from './heroData.js'
import { HERO_EX_REV } from './heroExMetaKeys.js'
import { getTokenListDisplayName, TRACKER_ITEM_META_KEY } from './participants.js'

const metaOf = (item) => item?.metadata?.[TRACKER_ITEM_META_KEY]

export function exportHeroes(items) {
  if (!isGmSync()) return
  const entries = items
    .filter((item) => metaOf(item))
    .map((item) => ({
      name: getTokenListDisplayName(item),
      data: sanitizeHeroData(metaOf(item)),
    }))
  openExportDialog({
    title: entries.length === 1 ? `${entries[0].name} sichern` : `${entries.length} Helden sichern`,
    filename: entries.length === 1 ? 'held.json' : 'helden.json',
    text: buildDataFile('heroes', entries),
  })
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

/** @param {{ onlyItemId?: string }} [opts] */
export async function importHeroes({ onlyItemId } = {}) {
  if (!isGmSync()) return
  const tokens = (await OBR.scene.items.getItems((item) => item.layer === 'CHARACTER')).filter(
    (item) => !onlyItemId || item.id === onlyItemId
  )
  openImportDialog({
    title: onlyItemId ? 'Held laden' : 'Helden laden',
    onText: (text, dialog) => {
      const entries = parseDataFile(text, 'heroes')
      dialog.close()
      openMappingDialog(entries, tokens)
    },
  })
}

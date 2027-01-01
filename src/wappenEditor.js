/**
 * Wiederverwendbarer Wappen-/Trefferzonen-Editor.
 *
 * Wird im globalen SL-Settings-Panel und im Helden-Settings-Modal genutzt.
 * Aufbau: W20-Leiste, Zonenliste (eine Zone aufgeklappt), Meldung bei Fehlern.
 * Verwaltet einen lokalen Zustand (Array von WappenDef[]); Änderungen
 * werden über `onChange` an den Aufrufer propagiert und dort zwischengespeichert,
 * bis dieser sie tatsächlich persistiert (z. B. „Speichern und schließen“).
 */

import { el } from './dom.js'
import {
  cloneDefaultWappenDefs,
  defaultSlot9Placeholder,
  MAX_WAPPEN,
  normalizeWappenDefs,
  normalizeSlot9Def,
  validateSlot9W20Overlap,
  validateW20Coverage,
  validateW20CoverageCore,
} from './wappenDefs.js'
import { buildZoneDetail, zoneEffectText, zoneName, zoneW20Text } from './wappenEditorZone.js'
/** Stellt sicher, dass die Wappen-Liste Slots 1..maxSlot enthält (auch leer). */
function padToWappenSlots(list, maxSlot = 8) {
  /** @type {Map<number, any>} */
  const bySlot = new Map()
  for (const d of list) bySlot.set(d.slot, d)
  const out = []
  for (let s = 1; s <= maxSlot; s++) {
    if (bySlot.has(s)) {
      out.push(bySlot.get(s))
    } else {
      out.push(
        s === 9
          ? { ...defaultSlot9Placeholder() }
          : {
              id: `wappen-${s}`,
              active: false,
              slot: s,
              abbr: '',
              label: '',
              tooltip: '',
              woundTooltip: '',
              w20Range: null,
              autoMods: [],
            }
      )
    }
  }
  return out
}

/** Nur Slot 9 (Helden-Einstellungen bei global/vierbeiner). */
function initSlot9OnlyState(initial) {
  if (Array.isArray(initial) && initial.length > 0) {
    const fromList = initial.find((d) => d?.slot === 9) ?? initial[0]
    const norm = normalizeSlot9Def(fromList)
    if (norm) return [norm]
  } else if (initial && typeof initial === 'object') {
    const norm = normalizeSlot9Def(initial)
    if (norm) return [norm]
  }
  return [{ ...defaultSlot9Placeholder() }]
}

/** „7“, „7 und 8“, „1, 2 und 3“ */
const joinNumbers = (list) =>
  list.length < 2 ? String(list[0]) : `${list.slice(0, -1).join(', ')} und ${list.at(-1)}`

/** Leerer Platz ohne Namen (auch der unberührte 9. Platzhalter). */
const isUnused = (d) =>
  !d.active &&
  !d.autoMods?.length &&
  ((!d.abbr && !d.label) || (d.id === 'slot9' && d.label === defaultSlot9Placeholder().label))

/**
 * @param {HTMLElement} host
 * @param {{
 *   initial: import('./wappenDefs.js').WappenDef[] | null | undefined,
 *   readOnly?: boolean,
 *   maxSlots?: number,
 *   onlySlot9?: boolean,
 *   templates?: Array<{ key: string, label: string, build: () => any[] }>,
 *   onRemove?: () => void,
 *   onChange?: (next: import('./wappenDefs.js').WappenDef[]) => void,
 *   onValidityChange?: (ok: boolean, message: string) => void,
 * }} opts
 * @returns {{
 *   getValue: () => import('./wappenDefs.js').WappenDef[],
 *   setValue: (next: import('./wappenDefs.js').WappenDef[]) => void,
 *   resetToDefaults: () => void,
 *   destroy: () => void,
 *   isValid: () => boolean,
 * }}
 */
export function mountWappenEditor(host, opts) {
  const readOnly = Boolean(opts?.readOnly)
  const onlySlot9 = Boolean(opts?.onlySlot9)
  const maxSlots = onlySlot9
    ? 1
    : Math.max(1, Math.min(MAX_WAPPEN, Math.floor(Number(opts?.maxSlots)) || 8))
  const toState = (list) =>
    onlySlot9 ? initSlot9OnlyState(list) : padToWappenSlots(normalizeWappenDefs(list), maxSlots)

  /** @type {import('./wappenDefs.js').WappenDef[]} */
  let state = toState(opts?.initial)
  /** Aufgeklappte Zone (Index in `state`), -1 = alle zu. */
  let openIndex = onlySlot9 ? 0 : -1
  /** @type {Map<number, () => void>} */
  const rowUpdaters = new Map()

  const bar = el('div', { className: 'kampf-zone-bar' })
  const validBox = el('div', { className: 'kampf-wappen-editor__validity' })
  const list = el('div', { className: 'kampf-zone-list' })
  const root = el('div', { className: 'kampf-wappen-editor' })

  const actionButton = (textContent, onClick) => {
    const node = el('button', { type: 'button', className: 'btn kampf-zone-action', textContent })
    node.addEventListener('click', (e) => {
      e.preventDefault()
      e.stopPropagation()
      onClick()
    })
    return node
  }

  const templates = (opts?.templates ?? []).filter((t) => typeof t?.build === 'function')
  if (!readOnly && !onlySlot9 && templates.length > 0) {
    root.appendChild(
      el(
        'div',
        { className: 'kampf-wappen-editor__templates' },
        el('span', { textContent: 'Neu beginnen mit:' }),
        ...templates.map((tpl) => actionButton(tpl.label, () => setValue(tpl.build())))
      )
    )
  }
  if (!onlySlot9) root.append(bar, validBox)
  root.appendChild(list)
  if (onlySlot9) root.appendChild(validBox)

  const addButton = actionButton('+ Zone hinzufügen', () => {
    const index = state.findIndex(isUnused)
    if (index < 0) return
    state[index].active = true
    openIndex = index
    renderList()
    emitChange()
  })
  if (!readOnly && !onlySlot9) {
    root.appendChild(addButton)
    if (templates.length === 0) {
      root.appendChild(
        actionButton('Auf Standard zurücksetzen', () => setValue(cloneDefaultWappenDefs()))
      )
    }
  }
  host.appendChild(root)

  function computeValidity() {
    if (onlySlot9) {
      const d = state[0]
      const ok = !d?.active || Boolean(String(d.abbr ?? '').trim())
      return { ok, missing: ok ? [] : [9], overlaps: [] }
    }
    const core = state.filter((d) => d.slot >= 1 && d.slot <= 8)
    const v = validateW20CoverageCore(core)
    const slot9 = state.find((d) => d.slot === 9 && d.active)
    if (!slot9) return v
    const ov = validateSlot9W20Overlap(state)
    if (ov.ok) {
      // Slot 9 darf Lücken der Kernzonen füllen (z. B. Schwanz beim Echsenwesen).
      const all = validateW20Coverage(state)
      return all.missing.length < v.missing.length ? all : v
    }
    return {
      ok: false,
      missing: v.missing,
      overlaps: ov.overlaps.map((n) => ({ n, ids: [slot9.id] })),
    }
  }

  /** Fehler in Klartext, leer wenn alles passt. */
  function problemText(v) {
    if (v.ok) return ''
    if (onlySlot9) return 'Der Zusatzzone fehlt das Kürzel.'
    const parts = []
    if (v.missing.length > 0) {
      const verb = v.missing.length === 1 ? 'trifft' : 'treffen'
      parts.push(`W20 ${joinNumbers(v.missing)} ${verb} keine Zone.`)
    }
    if (v.overlaps.length > 0) {
      const verb = v.overlaps.length === 1 ? 'ist' : 'sind'
      parts.push(`W20 ${joinNumbers(v.overlaps.map((o) => o.n))} ${verb} doppelt vergeben.`)
    }
    return parts.join(' ')
  }

  function renderBar() {
    if (onlySlot9) return
    bar.replaceChildren(
      ...Array.from({ length: 20 }, (_, i) => {
        const n = i + 1
        const hits = state.filter((d) => {
          const r = d.w20Range
          if (!d.active || !r || n < r.from || n > r.to) return false
          return r.parity === 'odd' ? n % 2 === 1 : r.parity === 'even' ? n % 2 === 0 : true
        })
        const def = hits[0]
        const cell = el(
          'button',
          {
            type: 'button',
            className: 'kampf-zone-bar__cell',
            title: `W20 ${n}: ${hits.length ? hits.map(zoneName).join(' und ') : 'keine Zone'}`,
          },
          el('span', { textContent: String(n) }),
          el('strong', {
            textContent: hits.length > 1 ? '!' : def ? def.abbr || '?' : '–',
          })
        )
        if (hits.length === 1) cell.dataset.zoneColor = String(def.slot)
        else cell.classList.add('kampf-zone-bar__cell--error')
        cell.addEventListener('click', (e) => {
          e.preventDefault()
          if (!def) return
          openIndex = state.indexOf(def)
          renderList()
        })
        return cell
      })
    )
  }

  function refresh() {
    const v = computeValidity()
    const message = problemText(v)
    renderBar()
    for (const update of rowUpdaters.values()) update()
    validBox.classList.toggle('kampf-wappen-editor__validity--ok', v.ok)
    validBox.classList.toggle('kampf-wappen-editor__validity--err', !v.ok)
    validBox.textContent = message || '✓ Alle Würfe 1–20 treffen genau eine Zone.'
    validBox.hidden = onlySlot9 && v.ok
    addButton.hidden = !state.some(isUnused)
    opts?.onValidityChange?.(v.ok, message)
  }

  function emitChange() {
    opts?.onChange?.(getValue())
    refresh()
  }

  function buildRow(def, index) {
    const open = index === openIndex
    const item = el('div', { className: 'kampf-zone' })
    item.classList.toggle('kampf-zone--open', open)
    item.classList.toggle('kampf-zone--inactive', !def.active && !onlySlot9)

    if (!onlySlot9) {
      const abbr = el('span', { className: 'kampf-zone__abbr' })
      abbr.dataset.zoneColor = String(def.slot)
      const name = el('span', { className: 'kampf-zone__name' })
      const w20 = el('span', { className: 'kampf-zone__w20' })
      const effect = el('span', { className: 'kampf-zone__effect' })
      const head = el(
        'button',
        { type: 'button', className: 'kampf-zone__head' },
        abbr,
        name,
        w20,
        effect,
        el('span', { textContent: open ? '▾' : '▸' })
      )
      head.setAttribute('aria-expanded', String(open))
      head.addEventListener('click', (e) => {
        e.preventDefault()
        openIndex = open ? -1 : index
        renderList()
      })
      item.appendChild(head)
      rowUpdaters.set(index, () => {
        abbr.textContent = def.abbr || '?'
        name.textContent = def.active ? zoneName(def) : `${zoneName(def)} (aus)`
        w20.textContent = def.active ? zoneW20Text(def, state) : ''
        effect.textContent = def.active ? zoneEffectText(def) : ''
      })
    }

    if (open) {
      const removable = onlySlot9 ? Boolean(opts?.onRemove) : def.active
      item.appendChild(
        buildZoneDetail(def, {
          state,
          readOnly,
          onChange: emitChange,
          removeLabel: onlySlot9 ? 'Zusatzzone entfernen' : 'Zone ausschalten',
          onRemove: !removable
            ? undefined
            : onlySlot9
              ? opts.onRemove
              : () => {
                  def.active = false
                  openIndex = -1
                  renderList()
                  emitChange()
                },
        })
      )
      if (!readOnly && !def.active && !onlySlot9) {
        item.appendChild(
          actionButton('Zone einschalten', () => {
            def.active = true
            renderList()
            emitChange()
          })
        )
      }
    }
    return item
  }

  function renderList() {
    rowUpdaters.clear()
    list.replaceChildren(
      ...state
        .map((def, index) => (onlySlot9 || !isUnused(def) ? buildRow(def, index) : null))
        .filter(Boolean)
    )
    for (const update of rowUpdaters.values()) update()
  }

  function isValid() {
    return computeValidity().ok
  }

  function getValue() {
    return state
      .filter((d) => d.active || d.abbr || d.label || (d.autoMods && d.autoMods.length))
      .map((d) => ({
        id: d.id,
        active: Boolean(d.active),
        slot: d.slot,
        abbr: d.abbr || '',
        label: d.label || '',
        tooltip: d.tooltip || '',
        woundTooltip: d.woundTooltip || '',
        w20Range: d.w20Range
          ? {
              from: d.w20Range.from,
              to: d.w20Range.to,
              parity: d.w20Range.parity,
              frontalSplit: d.w20Range.frontalSplit,
            }
          : null,
        autoMods: (d.autoMods || []).map((m) => ({ ...m })),
      }))
  }

  function setValue(next) {
    state = toState(Array.isArray(next) ? next : [])
    if (!onlySlot9) openIndex = -1
    renderList()
    emitChange()
  }

  function destroy() {
    root.remove()
  }

  renderList()
  refresh()

  return {
    getValue,
    setValue,
    resetToDefaults: () => setValue(cloneDefaultWappenDefs()),
    destroy,
    isValid,
  }
}
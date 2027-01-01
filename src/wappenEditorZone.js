/**
 * Aufgeklappte Ansicht einer Trefferzone im Zonen-Editor.
 */
import { el } from './dom.js'
import { formatWappenW20RangeText, WAPPEN_AUTO_MOD_FIELDS } from './wappenDefs.js'

const PER_STUFE_OPTIONS = [
  ['perStage', 'je Wundstufe (max 3)'],
  ['perWound', 'je Wunde (max 4)'],
  ['once', 'einmalig (ab 1 Wunde)'],
]

const PARITY_OPTIONS = [
  ['all', 'alle Zahlen'],
  ['odd', 'nur ungerade'],
  ['even', 'nur gerade'],
]

const FIELD_LABELS = { a: 'AW', inn: 'IN' }
const fieldLabel = (f) => FIELD_LABELS[f] ?? String(f).toUpperCase()

export const zoneName = (def) => def.label || def.abbr || 'Neue Zone'

/** Kurztext zur W20-Spalte der Zonenliste. */
export function zoneW20Text(def, state) {
  if (def.w20Range) return formatWappenW20RangeText(def.w20Range)
  const partner = state.find((d) => d.active && d.w20Range?.frontalSplit === def.id)
  return partner ? `wie ${zoneName(partner)}` : '–'
}

/** Kurztext zur Wirkung bei Wunden. */
export function zoneEffectText(def) {
  const mods = def.autoMods ?? []
  if (mods.length === 0) return 'keine Wirkung'
  const text = mods
    .slice(0, 3)
    .map((m) => `${fieldLabel(m.field)} ${m.delta > 0 ? '+' : '−'}${Math.abs(m.delta)}`)
    .join(', ')
  return mods.length > 3 ? `${text} …` : text
}

function select(options, value, disabled, onChange) {
  const node = el(
    'select',
    { className: 'init-row-extra-input init-row-extra-select', disabled },
    ...options.map(([v, label]) => el('option', { value: v, textContent: label }))
  )
  node.value = value
  node.addEventListener('change', () => onChange(node.value))
  return node
}

function input(type, value, disabled, props = {}) {
  return el('input', {
    type,
    className: 'init-row-extra-input',
    value: value ?? '',
    disabled,
    autocomplete: 'off',
    spellcheck: false,
    ...props,
  })
}

const field = (label, control) =>
  el('label', { className: 'kampf-zone-field' }, el('span', { textContent: label }), control)

function button(className, textContent, onClick) {
  const node = el('button', { type: 'button', className: `btn ${className}`, textContent })
  node.addEventListener('click', (e) => {
    e.preventDefault()
    e.stopPropagation()
    onClick()
  })
  return node
}

function buildW20Row(def, readOnly, onChange) {
  const num = (value, label) =>
    input('number', value, readOnly, { min: '1', max: '20', attrs: { 'aria-label': label } })
  const from = num(def.w20Range?.from, 'W20 von')
  const to = num(def.w20Range?.to, 'W20 bis')
  const update = () => {
    const f = parseInt(from.value, 10)
    const t = parseInt(to.value, 10)
    const clamp = (n) => Math.min(Math.max(1, n), 20)
    if (!Number.isFinite(f) && !Number.isFinite(t)) {
      def.w20Range = null
    } else {
      def.w20Range = {
        from: clamp(Number.isFinite(f) ? f : t),
        to: clamp(Number.isFinite(t) ? t : f),
        parity: parity.value,
        frontalSplit: def.w20Range?.frontalSplit ?? null,
      }
    }
    onChange()
  }
  const parity = select(PARITY_OPTIONS, def.w20Range?.parity ?? 'all', readOnly, update)
  from.addEventListener('change', update)
  to.addEventListener('change', update)
  return el(
    'div',
    { className: 'kampf-zone-w20' },
    el('span', { textContent: 'Trifft bei W20' }),
    from,
    el('span', { textContent: 'bis' }),
    to,
    parity
  )
}

function buildEffects(def, readOnly, onChange) {
  const list = el('div', { className: 'kampf-wappen-editor__mods-list' })
  const render = () => {
    list.replaceChildren(
      ...(def.autoMods ?? []).map((mod) => {
        const delta = input('number', String(mod.delta ?? 0), readOnly, {
          className: 'init-row-extra-input kampf-wappen-editor__mod-delta',
          attrs: { 'aria-label': 'Wert (negativ = Erschwernis)' },
        })
        delta.addEventListener('change', () => {
          const n = parseInt(delta.value, 10)
          mod.delta = Number.isFinite(n) ? Math.max(-99, Math.min(99, n)) : 0
          delta.value = String(mod.delta)
          onChange()
        })
        const row = el(
          'div',
          { className: 'kampf-wappen-editor__mod-row' },
          select(
            WAPPEN_AUTO_MOD_FIELDS.map((f) => [f, fieldLabel(f)]),
            mod.field,
            readOnly,
            (v) => {
              mod.field = v
              onChange()
            }
          ),
          delta,
          select(PER_STUFE_OPTIONS, mod.perStufe || 'perStage', readOnly, (v) => {
            mod.perStufe = v
            onChange()
          })
        )
        if (!readOnly) {
          const remove = button('kampf-wappen-editor__mod-rm', '×', () => {
            def.autoMods = def.autoMods.filter((m) => m !== mod)
            render()
            onChange()
          })
          remove.title = 'Wirkung entfernen'
          row.appendChild(remove)
        }
        return row
      })
    )
  }
  render()
  const wrap = el(
    'div',
    { className: 'kampf-wappen-editor__mods' },
    el('div', { className: 'kampf-wappen-editor__mods-title', textContent: 'Wirkung bei Wunden' }),
    list
  )
  if (!readOnly) {
    wrap.appendChild(
      button('kampf-wappen-editor__mod-add', '+ Wirkung hinzufügen', () => {
        if (!Array.isArray(def.autoMods)) def.autoMods = []
        def.autoMods.push({ field: 'at', delta: -1, perStufe: 'perStage' })
        render()
        onChange()
      })
    )
  }
  return wrap
}

/**
 * @param {import('./wappenDefs.js').WappenDef} def
 * @param {{
 *   state: import('./wappenDefs.js').WappenDef[],
 *   readOnly: boolean,
 *   onChange: () => void,
 *   removeLabel?: string,
 *   onRemove?: () => void,
 * }} opts
 */
export function buildZoneDetail(def, { state, readOnly, onChange, removeLabel, onRemove }) {
  const name = input('text', def.label, readOnly)
  name.addEventListener('input', () => {
    def.label = name.value.trim()
    onChange()
  })
  const abbr = input('text', def.abbr, readOnly, { maxLength: 2 })
  abbr.addEventListener('input', () => {
    def.abbr = Array.from(abbr.value.trim()).slice(0, 2).join('')
    onChange()
  })

  const textArea = (key) => {
    const node = el('textarea', {
      className: 'init-row-extra-input kampf-wappen-editor__textarea',
      rows: 2,
      value: def[key] ?? '',
      disabled: readOnly,
      spellcheck: false,
    })
    node.addEventListener('input', () => {
      def[key] = node.value
      onChange()
    })
    return node
  }

  const others = state.filter((d) => d !== def && (d.label || d.abbr))
  const split = select(
    [['', 'keine'], ...others.map((d) => [d.id, zoneName(d)])],
    def.w20Range?.frontalSplit ?? '',
    readOnly || !def.w20Range,
    (v) => {
      if (!def.w20Range) return
      def.w20Range.frontalSplit = v || null
      onChange()
    }
  )
  // Ein Wurf, der erst oben eingetragen wird, schaltet die Auswahl frei.
  const w20Row = buildW20Row(def, readOnly, () => {
    split.disabled = readOnly || !def.w20Range
    onChange()
  })

  const node = el(
    'div',
    { className: 'kampf-zone-detail' },
    el('div', { className: 'kampf-zone-names' }, field('Name', name), field('Kürzel (max. 2)', abbr)),
    w20Row,
    buildEffects(def, readOnly, onChange),
    el(
      'details',
      { className: 'kampf-zone-more' },
      el('summary', { textContent: 'Texte und Sonderfälle' }),
      field('Mouseover-Text der Zone', textArea('tooltip')),
      field('Mouseover-Text bei Wunden', textArea('woundTooltip')),
      field('Teilt Würfe mit (Treffer von hinten)', split)
    )
  )
  if (!readOnly && onRemove) {
    node.appendChild(button('kampf-zone-remove', removeLabel, onRemove))
  }
  return node
}

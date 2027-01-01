/**
 * Zonen-Fenster: sieht aus und bedient sich wie das Mod-Fenster im Heldenblock,
 * ergänzt um Zonenname, Ziel und Ein/Aus.
 */
import { el } from './dom.js'
import {
  DERIVED_RECALC_EXPLAIN,
  DERIVED_RECALC_FIELDS,
} from './heroExpandDerivedRecalc.js'
import { HERO_GROUP_IDS } from './heroGroups.js'
import {
  HIT_ZONE_MOD_FIELD_IDS,
  MAX_MOD_LABEL_LEN,
  MOD_CHIP_PALETTE,
  MOD_FIELDS,
  parseModValueInput,
} from './heroExMods.js'
import { createModValueRow, fillModFieldSelect } from './modValueRow.js'

const ATTRS = ['mu', 'kl', 'inn', 'ch', 'ff', 'ge', 'kk', 'ko', 'au']
const FIELDS = {
  werte: MOD_FIELDS.filter(
    (f) => !ATTRS.includes(f) && !HIT_ZONE_MOD_FIELD_IDS.includes(f)
  ),
  eigenschaften: ATTRS,
}
const P = 'init-hero-ex__mod-pop'
const DURATION_HINT = ' Leer lassen = gilt, solange der Held in der Zone steht.'

const button = (className, textContent, onclick, title = '') =>
  el('button', { type: 'button', className, textContent, onclick, title })

/** Leere Zeilen fallen weg; `null`, wenn eine Zeile unvollständig ist. */
function collectMods(rows) {
  const mods = []
  for (const row of rows.children) {
    const field = row.querySelector('select').value
    const raw = row.querySelector(`.${P}__inp--num-delta`).value.trim()
    if (!field && !raw) continue
    const parsed = parseModValueInput(raw)
    const durRaw = row.querySelector(`.${P}__inp--num-dur`).value.trim()
    const duration = Number(durRaw)
    if (!field || !parsed) return null
    if (durRaw && !(Number.isInteger(duration) && duration >= 1)) return null
    const mod = { field, delta: parsed.value, absolute: parsed.absolute }
    if (durRaw) mod.duration = duration
    if (!parsed.absolute) {
      if (row.querySelector(`.${P}__acc-round`).checked) mod.accrual = 'round'
      else if (row.querySelector(`.${P}__acc-action`).checked) mod.accrual = 'action'
    }
    mods.push(mod)
  }
  return mods
}

/**
 * @param {HTMLElement} host
 * @param {{
 *   config: ReturnType<import('./modZoneData.js').readZoneConfig>,
 *   onSave: (config: object) => void,
 *   onRemove: () => void,
 *   onClose: () => void,
 * }} opts
 */
export function mountZoneEditor(host, { config, onSave, onRemove, onClose }) {
  let chipColor = config.chipColor
  let groups = [...config.groups]

  const name = el('input', {
    type: 'text',
    className: `${P}__inp ${P}__inp--text ${P}__inp--bez20 kampf-zone__name`,
    placeholder: 'Zonenname',
    title: `Name der Zone (max. ${MAX_MOD_LABEL_LEN} Zeichen)`,
    maxLength: MAX_MOD_LABEL_LEN,
    value: config.name,
  })

  const colors = [{ id: null, label: 'Standard' }, ...MOD_CHIP_PALETTE]
  const colorButtons = colors.map((p) =>
    button(
      `${P}__chip-swatch ${P}__chip-swatch--${p.id ? `pal-${p.id}` : 'std'}`,
      p.id ? '' : '\u2014',
      () => {
        chipColor = p.id
        paint()
      },
      p.label
    )
  )

  const targetIds = [0, ...HERO_GROUP_IDS]
  const targetButtons = targetIds.map((id) =>
    button(
      'kampf-mod-target__btn',
      id ? `G${id}` : 'Alle',
      () => {
        if (!id) groups = []
        else if (groups.includes(id)) groups = groups.filter((g) => g !== id)
        else groups = [...groups, id].sort()
        paint()
      },
      id ? `Nur Gruppe ${id} (mehrere wählbar)` : 'Alle Kämpfer der Kampfliste'
    )
  )

  function paint() {
    colors.forEach((p, i) => {
      colorButtons[i].setAttribute('aria-pressed', String(chipColor === p.id))
    })
    targetIds.forEach((id, i) => {
      const on = id ? groups.includes(id) : groups.length === 0
      targetButtons[i].setAttribute('aria-pressed', String(on))
    })
  }

  const derive = el('input', {
    type: 'checkbox',
    className: `${P}__derived-chk`,
    checked: config.derive,
    title: DERIVED_RECALC_EXPLAIN,
  })
  const allowField = (f) => !derive.checked || !DERIVED_RECALC_FIELDS.includes(f)
  const rows = el('div', { className: `${P}__rows kampf-zone__rows` })
  derive.addEventListener('change', () => {
    for (const sel of rows.querySelectorAll('select')) {
      fillModFieldSelect(sel, sel.value, FIELDS, allowField)
    }
  })
  const addRow = (saved = null) => {
    const api = createModValueRow({
      fields: FIELDS,
      allowField,
      prefillMod: saved && { ...saved, permanent: !saved.duration },
      permanentHint: DURATION_HINT,
      onRemove: (row) => row.remove(),
    })
    rows.appendChild(api.row)
  }
  for (const mod of config.mods) addRow(mod)
  if (config.mods.length === 0) addRow()

  const error = el('p', { className: 'kampf-zone__error', hidden: true })
  const on = el('input', { type: 'checkbox', checked: config.on })

  const save = () => {
    const mods = collectMods(rows)
    error.hidden = mods !== null
    if (mods === null) {
      error.textContent = 'Bitte in jeder Zeile Feld, Wert und ggf. Dauer als Zahl angeben.'
      return
    }
    onSave({
      name: name.value.trim(),
      on: on.checked,
      derive: derive.checked,
      chipColor,
      groups,
      mods,
    })
  }

  const head = el(
    'div',
    { className: `${P}__head` },
    el(
      'div',
      { className: `${P}__head-top` },
      el('label', { className: `${P}__head-bez` }, name),
      el(
        'div',
        { className: `${P}__chip-colors` },
        el('div', { className: `${P}__chip-colors-row` }, ...colorButtons)
      ),
      el('div', { className: 'kampf-mod-target' }, ...targetButtons),
      el(
        'label',
        { className: `${P}__derived-head-lab`, title: DERIVED_RECALC_EXPLAIN },
        derive,
        el('span', { className: `${P}__derived-txt`, textContent: 'Werte ableiten' })
      )
    )
  )
  const foot = el(
    'div',
    { className: 'kampf-zone__foot' },
    button(`${P}__add-btn kampf-zone__add`, '+', () => addRow(), 'Weitere Zeile'),
    el('label', { className: `${P}__radio-lab--inline kampf-zone__on` }, on, ' Zone aktiv'),
    button(`${P}__ok kampf-zone__remove`, 'Zone lösen', onRemove),
    button(`${P}__ok kampf-zone__save`, 'Speichern', save)
  )
  const close = button(`${P}__cancel ${P}__cancel--floating`, '\u00D7', onClose, 'Abbrechen')

  paint()
  host.replaceChildren(
    el('div', { className: `kampf-zone ${P}` }, close, head, rows, error, foot)
  )
}
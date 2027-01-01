/**
 * Eingabezeile eines Mods (Feld, ±, Dauer, Akkumulation), gemeinsam für das
 * Mod-Fenster im Heldenblock und das Zonen-Fenster.
 */
import { HIT_ZONE_MOD_FIELD_IDS, MOD_FIELD_LABEL, MOD_FIELDS } from './heroExMods.js'

export const MOD_DURATION_PERMANENT_HINT =
  ' Leer lassen = dauerhaft (Permanent), bis der Mod im Strip entfernt wird.'

/**
 * @param {HTMLSelectElement} sel
 * @param {string | null | undefined} selected
 * @param {{ werte: string[], eigenschaften: string[] }} fields
 * @param {(field: string) => boolean} [allow]
 * @returns {string} gewähltes Feld oder ''
 */
export function fillModFieldSelect(sel, selected, fields, allow = () => true) {
  sel.replaceChildren()
  const opt0 = document.createElement('option')
  opt0.value = ''
  opt0.textContent = 'Feld\u2026'
  sel.appendChild(opt0)
  const mkOptGroup = (label, fieldIds) => {
    const og = document.createElement('optgroup')
    og.label = label
    for (const f of fieldIds) {
      if (!allow(f)) continue
      const o = document.createElement('option')
      o.value = f
      o.textContent = MOD_FIELD_LABEL[f] || f
      og.appendChild(o)
    }
    if (og.childElementCount > 0) sel.appendChild(og)
  }
  mkOptGroup('Werte', fields.werte)
  mkOptGroup('Eigenschaften', fields.eigenschaften)
  mkOptGroup('R\u00FCstung', [...HIT_ZONE_MOD_FIELD_IDS])
  const next =
    selected && MOD_FIELDS.includes(/** @type {any} */ (selected)) && allow(selected)
      ? selected
      : ''
  sel.value = next
  return next
}

function syncDurUiRow(durInp, accA, accR, permanentHint) {
  const acc = accR.checked ? 'round' : accA.checked ? 'action' : 'none'
  const base =
    acc === 'round'
      ? 'Dauer in Kampfrunden (1\u201399).'
      : 'Dauer in Aktionen (1\u201399; Helden-Turn und Phasen-Offset wie L.H.).'
  durInp.title = base + permanentHint
}

/**
 * @param {{
 *   fields: { werte: string[], eigenschaften: string[] },
 *   allowField?: (field: string) => boolean,
 *   initialField?: string | null,
 *   prefillMod?: Record<string, unknown> | null,
 *   permanentHint?: string,
 *   onRemove: (row: HTMLElement) => void,
 * }} opts
 */
export function createModValueRow({
  fields,
  allowField = () => true,
  initialField = null,
  prefillMod = null,
  permanentHint = MOD_DURATION_PERMANENT_HINT,
  onRemove,
}) {
  const row = document.createElement('div')
  row.className =
    'init-hero-ex__mod-pop__field-row init-hero-ex__mod-pop__field-row--value'
  const inner = document.createElement('div')
  inner.className = 'init-hero-ex__mod-pop__field-row-inner'

  const pillSlot = document.createElement('div')
  pillSlot.className = 'init-hero-ex__mod-pop__pill-slot'

  const sel = document.createElement('select')
  sel.className =
    'init-hero-ex__mod-pop__sel init-hero-ex__mod-pop__sel--uniform'
  sel.setAttribute('aria-label', 'Mod-Ziel-Feld')
  const preField =
    prefillMod &&
    typeof prefillMod.field === 'string' &&
    MOD_FIELDS.includes(/** @type {any} */ (prefillMod.field))
      ? prefillMod.field
      : null
  const pickField =
    preField ||
    (initialField && MOD_FIELDS.includes(/** @type {any} */ (initialField))
      ? initialField
      : null)
  row.dataset.modField = fillModFieldSelect(sel, pickField, fields, allowField)
  sel.addEventListener('change', () => {
    row.dataset.modField = sel.value
  })
  sel.dataset.modPopFieldSel = '1'
  pillSlot.appendChild(sel)

  const modPopDeltaWrap = document.createElement('label')
  modPopDeltaWrap.className =
    'init-hero-ex__mod-pop__field init-hero-ex__mod-pop__field--inrow'
  const modValueHint =
    '+2/\u22123 = \u00C4nderung; ohne Vorzeichen (10) = Fixwert'
  const modPopDeltaLbl = document.createElement('span')
  modPopDeltaLbl.textContent = '\u00B1'
  modPopDeltaLbl.title = modValueHint
  const modPopDelta = document.createElement('input')
  modPopDelta.type = 'text'
  modPopDelta.inputMode = 'numeric'
  modPopDelta.maxLength = 4
  modPopDelta.className =
    'init-hero-ex__mod-pop__inp init-hero-ex__mod-pop__inp--num init-hero-ex__mod-pop__inp--num-delta'
  modPopDelta.placeholder = '\u00B1/N'
  modPopDelta.title = modValueHint
  modPopDelta.setAttribute('aria-label', modValueHint)
  modPopDeltaWrap.append(modPopDeltaLbl, modPopDelta)

  const modPopDurWrap = document.createElement('label')
  modPopDurWrap.className =
    'init-hero-ex__mod-pop__field init-hero-ex__mod-pop__field--inrow init-hero-ex__mod-pop__field--dur'
  const labFuer = document.createElement('span')
  labFuer.className = 'init-hero-ex__mod-pop__dur-fuer'
  labFuer.textContent = 'für'
  const modPopDur = document.createElement('input')
  modPopDur.type = 'text'
  modPopDur.inputMode = 'numeric'
  modPopDur.maxLength = 2
  modPopDur.className =
    'init-hero-ex__mod-pop__inp init-hero-ex__mod-pop__inp--num init-hero-ex__mod-pop__inp--num-dur'
  modPopDur.placeholder = 'N'
  modPopDur.title =
    'Dauer in Aktionen (1\u201399). Helden-Turn und Phasen-Offset wie L.H.' + permanentHint
  modPopDur.setAttribute(
    'aria-label',
    'Dauer in Aktionen; leer für dauerhaften Mod bis zur manuellen Entfernung'
  )
  const labAktionen = document.createElement('span')
  labAktionen.className = 'init-hero-ex__mod-pop__dur-akt'
  labAktionen.textContent = 'Aktion(en)'
  modPopDurWrap.append(labFuer, modPopDur, labAktionen)

  const modPopAccField = document.createElement('div')
  modPopAccField.className = 'init-hero-ex__mod-pop__acc-inline'
  modPopAccField.setAttribute('role', 'group')
  modPopAccField.setAttribute('aria-label', 'Akkumulation')
  const accHint = document.createElement('span')
  accHint.className = 'init-hero-ex__mod-pop__acc-hint'
  accHint.textContent = 'immer jede'
  accHint.title =
    'Ohne Haken: fester Mod-Wert über die gewählte Dauer (nicht pro Aktion/KR aufsummiert).'
  const modPopAccAction = document.createElement('input')
  modPopAccAction.type = 'checkbox'
  modPopAccAction.className =
    'init-hero-ex__mod-pop__acc-chk init-hero-ex__mod-pop__acc-action'
  modPopAccAction.value = 'action'
  const labAct = document.createElement('label')
  labAct.className =
    'init-hero-ex__mod-pop__radio-lab init-hero-ex__mod-pop__radio-lab--inline init-hero-ex__mod-pop__acc-chk-lab'
  labAct.title = 'Pro Helden-Aktion (INI-Schritt): Wert addiert pro Tick'
  labAct.append(modPopAccAction, document.createTextNode(' Aktion'))
  const modPopAccRound = document.createElement('input')
  modPopAccRound.type = 'checkbox'
  modPopAccRound.className =
    'init-hero-ex__mod-pop__acc-chk init-hero-ex__mod-pop__acc-round'
  modPopAccRound.value = 'round'
  const labKr = document.createElement('label')
  labKr.className =
    'init-hero-ex__mod-pop__radio-lab init-hero-ex__mod-pop__radio-lab--inline init-hero-ex__mod-pop__acc-chk-lab'
  labKr.title = 'Pro Kampfrunde: Wert addiert je KR'
  labKr.append(modPopAccRound, document.createTextNode(' KR'))
  modPopAccField.append(accHint, labAct, labKr)

  const syncThisRowDur = () =>
    syncDurUiRow(modPopDur, modPopAccAction, modPopAccRound, permanentHint)
  const onAccToggle = () => {
    syncThisRowDur()
  }
  modPopAccAction.addEventListener('change', () => {
    if (modPopAccAction.checked) modPopAccRound.checked = false
    onAccToggle()
  })
  modPopAccRound.addEventListener('change', () => {
    if (modPopAccRound.checked) modPopAccAction.checked = false
    onAccToggle()
  })
  syncThisRowDur()

  if (prefillMod) {
    const dRaw = Number(prefillMod.delta)
    if (Number.isFinite(dRaw)) {
      if (prefillMod.absolute === true) {
        modPopDelta.value = String(dRaw)
      } else if (dRaw !== 0) {
        modPopDelta.value = dRaw > 0 ? `+${dRaw}` : String(dRaw)
      }
    }
    const perm = prefillMod.permanent === true
    if (perm) {
      modPopDur.value = ''
    } else {
      const durN = Math.max(1, Math.floor(Number(prefillMod.duration)) || 1)
      modPopDur.value = String(durN)
    }
    const accRaw = String(prefillMod.accrual ?? 'none').toLowerCase()
    modPopAccAction.checked = accRaw === 'action'
    modPopAccRound.checked = accRaw === 'round'
    if (modPopAccRound.checked) modPopAccAction.checked = false
    if (modPopAccAction.checked) modPopAccRound.checked = false
    syncThisRowDur()
  }

  const rowX = document.createElement('button')
  rowX.type = 'button'
  rowX.className = 'init-hero-ex__mod-pop__row-x'
  rowX.textContent = '\u00D7'
  rowX.title = 'Zeile entfernen'
  rowX.setAttribute('aria-label', 'Zeile entfernen')
  rowX.addEventListener('click', (e) => {
    e.preventDefault()
    e.stopPropagation()
    onRemove(row)
  })

  inner.append(pillSlot, modPopDeltaWrap)
  inner.append(modPopDurWrap, modPopAccField, rowX)
  row.appendChild(inner)

  return {
    row,
    focusDelta: () => {
      modPopDelta.focus({ preventScroll: true })
      modPopDelta.select()
    },
    focusSelect: () => {
      sel.focus({ preventScroll: true })
    },
  }
}
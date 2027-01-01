/**
 * Noch nicht verrechnete INI-Änderung: Beim Setzen der INI wird gemerkt, was
 * IB − BE + W6 in dem Moment ergab. Weicht die Rechnung später davon ab, zeigt
 * das INI-Feld ein „!“. Verrechnet wird nur die Differenz, damit von Hand
 * gesetzte Werte erhalten bleiben.
 *
 * Umgekehrt: Wurde eine INI eingetragen, die nicht zur Rechnung passt, zeigt
 * ein oranges „!“ das an; ein Klick gleicht die Differenz per IB-Mod aus.
 */
import OBR from '@owlbear-rodeo/sdk'
import { getCombat } from './combatRoom.js'
import { canEditSceneItem, isGmSync } from './editAccess.js'
import { readNavIniForModPatchDom } from './heroAutoMods.js'
import { HERO_EX_BE, HERO_EX_IB, HERO_EX_W6 } from './heroExMetaKeys.js'
import {
  buildHeroExModRecord,
  effectiveAdjustmentForField,
  HERO_EX_MODS,
  INI_BALANCE_BUNDLE_ID,
} from './heroExMods.js'
import { applyIbBeModsForIniCompute, computeIniFromIbBeW6 } from './iniCompute.js'
import { applyIniNegativePoolShiftForMetaMutation } from './krCounters.js'
import { applyIniLockCharges, isHeroIniBelowZero } from './krIniLock.js'
import { ensureZaoRootsForIni } from './krZaoRootEnsure.js'
import { rebaseLhCounterForIniChange } from './lhMeta.js'
import { readOwnerIniReferenceForMods } from './ownerIniReference.js'
import { TRACKER_ITEM_META_KEY } from './participants.js'
import { hookIniForLink, LH_DONE_STEP_ID, normalizePhases } from './phaseLinks.js'

/** Rechenergebnis (IB − BE + W6 mit Mods) beim letzten Setzen der INI. */
export const INI_CALC_BASE = 'iniCalcBase'

function currentContext() {
  const combat = getCombat()
  return {
    round: combat.started ? combat.round : null,
    navIni: readNavIniForModPatchDom(),
  }
}

/**
 * INI laut IB − BE + W6 inklusive aktiver IB-/BE-Mods; `null` wenn unvollständig.
 *
 * @param {Record<string, unknown>} meta
 * @param {{ round: number | null, navIni: number }} [ctx]
 */
export function calculatedIni(meta, ctx = currentContext()) {
  const ibRaw = String(meta?.[HERO_EX_IB] ?? '').trim()
  const beRaw = String(meta?.[HERO_EX_BE] ?? '').trim()
  const w6 = String(meta?.[HERO_EX_W6] ?? '').trim()
  if (ibRaw === '' || beRaw === '' || w6 === '') return null
  const { ib, be } = applyIbBeModsForIniCompute(
    meta,
    ibRaw,
    beRaw,
    readOwnerIniReferenceForMods(meta),
    ctx.round,
    ctx.navIni,
    effectiveAdjustmentForField
  )
  const n = computeIniFromIbBeW6(ib, be, w6)
  return n === null ? null : Math.round(n)
}

/** Nach jedem Setzen von `m.initiative` aufrufen. */
export function markIniCalcBase(m) {
  const calc = calculatedIni(m)
  if (calc === null) delete m[INI_CALC_BASE]
  else m[INI_CALC_BASE] = calc
}

/** @returns {{ from: number, to: number, calc: number } | null} */
export function pendingIniChange(meta, ctx = currentContext()) {
  const base = meta?.[INI_CALC_BASE]
  const raw = String(meta?.initiative ?? '').trim().replace(',', '.')
  const from = Number(raw)
  if (!Number.isFinite(base) || raw === '' || !Number.isFinite(from)) return null
  const calc = calculatedIni(meta, ctx)
  if (calc === null || calc === base) return null
  return { from, to: Math.round((from + calc - base) * 100) / 100, calc }
}

/** @returns {boolean} true wenn die INI geändert wurde */
export function applyPendingIniToMeta(m, ctx = currentContext()) {
  const pending = pendingIniChange(m, ctx)
  if (!pending) return false
  const iniStr = String(pending.to)
  const wasBelow = isHeroIniBelowZero(m)
  const started = ctx.round != null
  if (started) rebaseLhCounterForIniChange(m, ctx.round, iniStr)
  m.initiative = iniStr
  applyIniLockCharges(m)
  if (started) {
    applyIniNegativePoolShiftForMetaMutation(m, wasBelow, isHeroIniBelowZero(m))
  }
  ensureZaoRootsForIni(m, ctx.round)
  m[INI_CALC_BASE] = pending.calc
  return true
}

/**
 * Je Aktion eine Zeile mit ihrer INI: die 1. am Helden, ab der 2. an den
 * regulären Aktionsphasen.
 */
function actionIniLines(meta) {
  const { links } = normalizePhases(meta.phases)
  const later = links
    .filter((l) => !l.heroExtra && l.lhEnd !== true)
    .map((l) => hookIniForLink(l.id, meta.initiative, links))
    .filter((ini) => ini !== null && ini >= 0)
    .sort((a, b) => b - a)
  return [meta.initiative, ...later]
    .map((ini, i) => `\n${i + 1}. INI ${ini}`)
    .join('')
}

/** @returns {{ ini: number, calc: number, diff: number } | null} */
export function iniMismatch(meta, ctx = currentContext()) {
  const raw = String(meta?.initiative ?? '').trim().replace(',', '.')
  const ini = Number(raw)
  if (raw === '' || !Number.isFinite(ini)) return null
  const calc = calculatedIni(meta, ctx)
  if (calc === null) return null
  /* Nachkommastellen dienen nur der Reihenfolge. */
  const diff = Math.trunc(ini) - calc
  return diff === 0 ? null : { ini, calc, diff }
}

/**
 * Gleicht die Rechnung an die eingetragene INI an; die INI selbst bleibt.
 * Je Held gibt es nur einen Ausgleichs-Mod.
 *
 * @returns {boolean} true wenn der Mod geändert wurde
 */
export function balanceIniInMeta(m, ctx = currentContext()) {
  const mismatch = iniMismatch(m, ctx)
  if (!mismatch) return false
  const mods = Array.isArray(m[HERO_EX_MODS]) ? m[HERO_EX_MODS] : []
  const old = mods.find((x) => x?.bundleId === INI_BALANCE_BUNDLE_ID)
  const rest = mods.filter((x) => x !== old)
  const delta = (Number(old?.delta) || 0) + mismatch.diff
  if (delta !== 0) {
    const next = buildHeroExModRecord({
      field: 'ib',
      delta,
      duration: 99,
      permanent: true,
      label: 'INI-Ausgleich',
      bundleId: INI_BALANCE_BUNDLE_ID,
      currentRound: ctx.round,
      currentNavIni: ctx.navIni,
    })
    if (!next) return false
    rest.push(old ? { ...next, id: old.id } : next)
  }
  if (rest.length === 0) delete m[HERO_EX_MODS]
  else m[HERO_EX_MODS] = rest
  /* Der Ausgleich ist in der INI schon enthalten. */
  const calc = calculatedIni(m, ctx)
  if (calc !== null) m[INI_CALC_BASE] = calc
  return true
}

async function writeIniBalance(id, ctx) {
  await OBR.scene.items.updateItems([id], (drafts) => {
    for (const d of drafts) {
      const m = d.metadata[TRACKER_ITEM_META_KEY]
      if (m) balanceIniInMeta(m, ctx)
    }
  })
}

async function writePendingIni(ids, ctx) {
  await OBR.scene.items.updateItems(ids, (drafts) => {
    for (const d of drafts) {
      const m = d.metadata[TRACKER_ITEM_META_KEY]
      if (m) applyPendingIniToMeta(m, ctx)
    }
  })
}

/** Zu Beginn einer neuen Kampfrunde alle offenen Änderungen verrechnen. */
export async function applyAllPendingIni(round) {
  const ctx = { round, navIni: Number.POSITIVE_INFINITY }
  const items = await OBR.scene.items.getItems()
  const ids = items
    .filter((i) => pendingIniChange(i.metadata?.[TRACKER_ITEM_META_KEY], ctx))
    .map((i) => i.id)
  if (ids.length > 0) await writePendingIni(ids, ctx)
}

function createMark() {
  const mark = document.createElement('button')
  mark.type = 'button'
  mark.className = 'init-row-ini-pending'
  mark.textContent = '!'
  mark.addEventListener('click', (e) => {
    e.preventDefault()
    e.stopPropagation()
    const { kind, ownerId } = mark.dataset
    if (kind === 'balance') void writeIniBalance(ownerId, currentContext())
    else void writePendingIni([ownerId], currentContext())
  })
  return mark
}

/**
 * „!“ vor den INI-Feldern der Heldenzeilen und ihrer Aktionsphasen setzen bzw.
 * entfernen. Nur im Kampf, sichtbar für SL und Besitzer, anklickbar für die SL.
 * Rot: Werte geändert, INI noch nicht verrechnet. Orange: INI passt nicht zur
 * Rechnung.
 *
 * @param {HTMLElement} listRoot
 * @param {any[]} items
 */
export function syncIniPendingMarks(listRoot, items) {
  const ctx = currentContext()
  const gm = isGmSync()
  const byId = new Map((items ?? []).map((i) => [i.id, i]))
  for (const li of listRoot.querySelectorAll('li.init-row')) {
    const ownerId = li.dataset.phaseOwnerId ?? li.dataset.itemId
    const main = li.querySelector(':scope > .init-row-main')
    const input = main?.querySelector('.init-row-init')
    if (!ownerId || !input) continue
    const item = byId.get(ownerId)
    /* Die Ziel-INI nach einer L.H. ist fest und wandert nicht mit. */
    const visible =
      ctx.round != null &&
      li.dataset.phaseLinkId !== LH_DONE_STEP_ID &&
      canEditSceneItem(item)
    const meta = item?.metadata?.[TRACKER_ITEM_META_KEY]
    const pending = visible ? pendingIniChange(meta, ctx) : null
    const mismatch = visible && !pending ? iniMismatch(meta, ctx) : null
    let mark = main.querySelector(':scope > .init-row-ini-pending')
    if (!pending && !mismatch) {
      mark?.remove()
      continue
    }
    if (!mark) main.appendChild((mark = createMark()))
    mark.dataset.ownerId = ownerId
    mark.dataset.kind = pending ? 'pending' : 'balance'
    mark.classList.toggle('init-row-ini-pending--balance', !pending)
    mark.disabled = !gm
    if (pending) {
      const shown = Number(String(input.value).replace(',', '.'))
      const isPhase = Boolean(li.dataset.phaseOwnerId)
      const from = isPhase ? shown : pending.from
      const to = isPhase ? shown + pending.to - pending.from : pending.to
      /* Auf einer Kopie verrechnen: so stimmen auch neue oder entfallende Aktionen. */
      const after = structuredClone(meta)
      applyPendingIniToMeta(after, ctx)
      mark.title =
        `INI geändert: ${from} → ${to}. Gilt ab der nächsten Kampfrunde` +
        (gm ? ' (Klick: sofort verrechnen).' : '.') +
        actionIniLines(after)
    } else {
      const diff = mismatch.diff > 0 ? `+${mismatch.diff}` : `−${-mismatch.diff}`
      mark.title =
        `INI ${mismatch.ini} passt nicht zu IB − BE + W6 = ${mismatch.calc}.` +
        (gm ? ` Klick: Mod „INI-Ausgleich“ (IB ${diff}).` : '') +
        actionIniLines(meta)
    }
    mark.setAttribute('aria-label', mark.title)
  }
}

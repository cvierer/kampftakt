/**
 * Noch nicht verrechnete INI-Änderung: Beim Setzen der INI wird gemerkt, was
 * IB − BE + W6 in dem Moment ergab. Weicht die Rechnung später davon ab, zeigt
 * das INI-Feld ein „!“. Verrechnet wird nur die Differenz, damit von Hand
 * gesetzte Werte erhalten bleiben.
 */
import OBR from '@owlbear-rodeo/sdk'
import { getCombat } from './combatRoom.js'
import { canEditSceneItem, isGmSync } from './editAccess.js'
import { readNavIniForModPatchDom } from './heroAutoMods.js'
import { HERO_EX_BE, HERO_EX_IB, HERO_EX_W6 } from './heroExMetaKeys.js'
import { effectiveAdjustmentForField } from './heroExMods.js'
import { applyIbBeModsForIniCompute, computeIniFromIbBeW6 } from './iniCompute.js'
import { applyIniNegativePoolShiftForMetaMutation } from './krCounters.js'
import { applyIniLockCharges, isHeroIniBelowZero } from './krIniLock.js'
import { ensureZaoRootsForIni } from './krZaoRootEnsure.js'
import { rebaseLhCounterForIniChange } from './lhMeta.js'
import { readOwnerIniReferenceForMods } from './ownerIniReference.js'
import { TRACKER_ITEM_META_KEY } from './participants.js'
import { LH_DONE_STEP_ID } from './phaseLinks.js'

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
    void writePendingIni([mark.dataset.ownerId], currentContext())
  })
  return mark
}

/**
 * „!“ an den INI-Feldern der Heldenzeilen und ihrer Aktionsphasen setzen bzw.
 * entfernen. Nur im Kampf, nur für SL und Besitzer.
 *
 * @param {HTMLElement} listRoot
 * @param {any[]} items
 */
export function syncIniPendingMarks(listRoot, items) {
  const ctx = currentContext()
  const byId = new Map((items ?? []).map((i) => [i.id, i]))
  for (const li of listRoot.querySelectorAll('li.init-row')) {
    const ownerId = li.dataset.phaseOwnerId ?? li.dataset.itemId
    const main = li.querySelector(':scope > .init-row-main')
    const input = main?.querySelector('.init-row-init')
    if (!ownerId || !input) continue
    const item = byId.get(ownerId)
    /* Die Ziel-INI nach einer L.H. ist fest und wandert nicht mit. */
    const pending =
      ctx.round != null &&
      li.dataset.phaseLinkId !== LH_DONE_STEP_ID &&
      canEditSceneItem(item)
        ? pendingIniChange(item.metadata?.[TRACKER_ITEM_META_KEY], ctx)
        : null
    let mark = main.querySelector(':scope > .init-row-ini-pending')
    if (!pending) {
      mark?.remove()
      continue
    }
    if (!mark) main.appendChild((mark = createMark()))
    const shown = Number(String(input.value).replace(',', '.'))
    const isPhase = Boolean(li.dataset.phaseOwnerId)
    const from = isPhase ? shown : pending.from
    const to = isPhase ? shown + pending.to - pending.from : pending.to
    const gm = isGmSync()
    mark.dataset.ownerId = ownerId
    mark.disabled = !gm
    mark.title =
      `INI geändert: ${from} → ${to}. Gilt ab der nächsten Kampfrunde` +
      (gm ? ' (Klick: sofort verrechnen).' : '.')
    mark.setAttribute('aria-label', mark.title)
  }
}

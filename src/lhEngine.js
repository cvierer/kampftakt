/**
 * lhEngine.js — Zentrale Quelle der Längerfristigen-Handlung-Wahrheit (V2).
 *
 * Diese Datei ist die einheitliche Fassade für alles rund um die L.H.:
 *   • Datenmodell + Migration alter Felder (verlustarm)
 *   • Lifecycle:  startOrCancelLh / cancelLh
 *   • Trigger an Helden-INI und Helden-INI − 8 (bestehende Engine-Logik)
 *   • KR-Übertrag (firedMask reset pro Kampfrunde)
 *   • INI < 0 Sonderregel: nur ein Trigger pro KR (bereits implizit, weil
 *     T = heroIni − 8 < 0 herausgefiltert wird)
 *   • Sperr-Prädikat `isLhActive(meta)` in lhMeta.js für Ang/SRA/Schild/Parade/ZAO/Transfer
 *   • UI-Helfer: "Aktion N / M"-Text + Pie-Füllgrad
 *   • Phase-Links: 1 Wurzel auf Offset 8 (an INI − 8) beim Start anlegen
 *
 * Bestehendes Trigger-/Maskenverhalten in `runLongHandlungAfterCombatUpdate`
 * (siehe `longHandlung.js`) bleibt unverändert — diese Datei wird zur
 * einzigen öffentlichen API für UI/Locks und delegiert bei Bedarf.
 */

import OBR from '@owlbear-rodeo/sdk'
import { canEditSceneItem } from './editAccess.js'
import { TRACKER_ITEM_META_KEY } from './participants.js'
import { getActionStamps, getCombat } from './combatRoom.js'
import {
  chargeValueFromMarks,
  marksFromChargeValue,
  normalizeKrDigit,
} from './krDigit.js'
import {
  clearKrLhStampsForItem,
  KR_FIRST_SLOT_KIND,
  KR_LH_ACTION,
  KR_LH_SECOND,
  KR_LH_VOID_BY_TRANSFER,
  KR_MOTHER_PRIMARY_USED_THIS_ROUND,
  KR_PRIMARY_LADUNG,
  KR_SRA,
  ensureLhEndRootAtHook,
  patchZaoSlot,
  readKrFirstSlotKind,
  settleHeroKrAfterLh,
} from './krCounters.js'
import {
  hookIniForLink,
  normalizePhases,
  patchItemPhases,
  resolveCurrentNavIniForCombat,
  sortedLinksForLayout,
} from './phaseLinks.js'
import { collectSortedParticipants } from './participants.js'
import {
  freezeLhCommitKrPriorSpendFromLive,
  isLhActive,
  lhEndsInRound,
  readLhCommitKrPriorSpendForRound,
  LH_COMMIT_INI,
  LH_COMMIT_KR_PRIOR_SPEND,
  LH_COMMIT_ROUND,
  LH_DONE_INI,
  LH_DONE_ROUND,
  LH_KR_FIRED_MASK,
  LH_KR_FIRED_ROUND,
  LH_MAX,
  LH_REBASE_ROUND,
  LH_REBASE_TICKS,
  LH_REM,
  priorKrSpendRawForLhFreeze,
  readLhMechanics,
  readLhState,
} from './lhMeta.js'

/** @type {Promise<void> | null} */
let lhLifecyclePromise = null

/** @type {(() => void) | null} */
let onLhCommitRenderFlush = null
/** @type {Promise<void> | null} */
let lhRenderFlushPromise = null

/**
 * @param {() => void | Promise<void>} fn
 */
export function registerLhCommitRenderFlush(fn) {
  onLhCommitRenderFlush = fn
}

function notifyLhCommitRenderFlush() {
  if (!onLhCommitRenderFlush) return
  try {
    const result = onLhCommitRenderFlush()
    if (result && typeof result.then === 'function') {
      lhRenderFlushPromise = result.finally(() => {
        if (lhRenderFlushPromise === result) lhRenderFlushPromise = null
      })
    }
  } catch {
    /* ignore */
  }
}

/**
 * Kurz warten auf laufenden L.H.-Start/Abbrechen — ohne Render-Flush-Blockade
 * (die bis 400 ms Navigation verzoegerte).
 */
export async function awaitLhLifecycleIdle() {
  if (lhLifecyclePromise) {
    await Promise.race([
      lhLifecyclePromise,
      new Promise((r) => setTimeout(r, 40)),
    ])
  }
}

function trackLhLifecyclePromise(promise) {
  lhLifecyclePromise = promise.finally(() => {
    if (lhLifecyclePromise === promise) lhLifecyclePromise = null
  })
  return lhLifecyclePromise
}

/**
 * Migrationshelfer: bereinigt ausgelaufene Legacy-Felder, falls vorhanden.
 * In-place; idempotent.
 *
 * Default-Strategie: `migrate_lossy` — alte Hilfsfelder werden gelöscht;
 * `lhMax`/`lhRemaining`/`lhKrFiredRound`/`lhKrFiredMask` bleiben aktive
 * Fortschrittsdaten (Schemata sind kompatibel).
 *
 * @param {Record<string, unknown>} m
 */
function migrateLegacyLhFields(m) {
  if (!m || typeof m !== 'object') return
  delete m.lhPendingSecondRound
  delete m.lhPendingSecondTargetIni
}

/**
 * Komfort-Text "Aktion N / M" für UI-Badges. Liefert leeren String, wenn
 * keine L.H. aktiv ist. Bei `GO!` (letzter offener Auslöser einer mehrteiligen
 * L.H.) wird `M / M` ausgegeben — die UI kann das `GO!`-Label parallel
 * anzeigen (Pie-Text kommt aus lhMeta: lhProgressFractionText).
 *
 * @param {unknown} meta
 * @param {number | null | undefined} combatRound
 */
export function actionStepText(meta, combatRound = null) {
  const st = readLhState(meta)
  if (!(st.max > 0 && st.rem > 0)) return ''
  if (st.max > 1 && st.rem === 1) return `${st.max} / ${st.max}`
  const naive = st.max - st.rem + 1
  return `${naive} / ${st.max}`
}

/** INI der aktuellen Navigationsposition; ohne laufenden Kampf null. */
async function currentNavIni() {
  const combat = getCombat()
  if (!combat.started) return null
  const items = await OBR.scene.items.getItems()
  const rows = collectSortedParticipants(items)
  return resolveCurrentNavIniForCombat(rows, items, [], combat.round, combat)
}

/**
 * In dieser KR bereits verbrauchte Aktionen: was die Navigation schon hinter
 * sich gelassen hat, bzw. was vor dem L.H.-Start gestempelt war.
 */
function lhSpentThisRound(m, navIni) {
  const ini = Number(String(m.initiative ?? '').trim().replace(',', '.'))
  if (navIni == null || !Number.isFinite(ini)) return 0
  const mech = readLhMechanics(m)
  let passed = navIni < ini ? 1 : 0
  if (ini >= 0 && navIni < Math.max(0, ini + mech.triggerIniStep)) passed = 2
  const prior =
    Number(m[LH_COMMIT_ROUND]) === getCombat().round
      ? Number(m[LH_COMMIT_KR_PRIOR_SPEND]) || 0
      : 0
  return Math.max(passed, prior)
}

/** Endet die L.H. noch in der Startrunde an der 2.AO, dort das Abschlussobjekt anlegen. */
function ensureLhEndRootForCommitRound(m, round) {
  const ini = Number(String(m.initiative ?? '').trim().replace(',', '.'))
  if (!Number.isFinite(ini)) return
  const mech = readLhMechanics(m)
  const { endsInThisRound, endIni } = lhEndsInRound(
    Number(m[LH_MAX]),
    Number(m[LH_COMMIT_ROUND]),
    round,
    ini,
    mech.actionsPerKr,
    mech.triggerIniStep,
    Number(m[LH_COMMIT_INI]),
    readLhCommitKrPriorSpendForRound(m, round)
  )
  if (!endsInThisRound || !(endIni < ini) || endIni < 0) return
  ensureLhEndRootAtHook(m, endIni, ini - endIni)
}

/**
 * Längerfristige Handlung starten oder beenden.
 *  • `n >= 1` startet (oder ersetzt) die L.H. mit `n` Aktionen.
 *  • `n <= 0` (oder leerer String) bricht eine laufende L.H. ab.
 *
 * @param {string} itemId
 * @param {string | number} text
 * @param {{ stampPhaseLinkId?: string | null, commitIni?: number | null }} [opts]
 */
export async function startOrCancelLh(itemId, text, opts) {
  const run = async () => {
    const o = opts ?? {}
    const trimmed = String(text ?? '').trim()
    const n =
      trimmed === '' ? 0 : Math.floor(Number(trimmed.replace(',', '.')))
    if (trimmed !== '' && (!Number.isFinite(n) || n < 0)) return
    const combat = getCombat()
    /* Ansage zwischen zwei Runden gilt für die kommende. */
    const round = !combat.started
      ? 1
      : combat.roundIntroPending
        ? (combat.roundIntroPrevRound || combat.round) + 1
        : combat.round
    const navIni = n <= 0 ? await currentNavIni() : null
    const stampsAtCommit = getActionStamps()
    await OBR.scene.items.updateItems([itemId], (drafts) => {
    for (const d of drafts) {
      const m = d.metadata[TRACKER_ITEM_META_KEY]
      if (!m) continue
      if (n <= 0) {
        const spent = isLhActive(m) ? lhSpentThisRound(m, navIni) : 0
        settleHeroKrAfterLh(m, spent, { forcePrimaryReset: true })
      } else {
        migrateLegacyLhFields(m)
        // S.R.A. mit Dauer > 1 läuft intern als L.H.; Dauer 1 bleibt S.R.A.
        if (n > 1 && readKrFirstSlotKind(m) === 'sra') {
          const oldMarks = marksFromChargeValue(normalizeKrDigit(m[KR_SRA]))
          m[KR_SRA] = 1
          m[KR_FIRST_SLOT_KIND] = 'lh'
          m[KR_LH_ACTION] = chargeValueFromMarks(oldMarks)
          m[KR_LH_SECOND] = 0
          delete m[KR_LH_VOID_BY_TRANSFER]
          m[KR_PRIMARY_LADUNG] = m[KR_LH_ACTION]
        }
        m[LH_MAX] = n
        m[LH_REM] = n
        m[LH_KR_FIRED_ROUND] = round
        m[LH_KR_FIRED_MASK] = 0
        m[LH_COMMIT_ROUND] = round
        delete m[LH_COMMIT_INI]
        delete m[LH_DONE_ROUND]
        delete m[LH_DONE_INI]
        delete m[LH_REBASE_ROUND]
        delete m[LH_REBASE_TICKS]
        const liveMother = Math.max(
          0,
          Math.floor(Number(m[KR_MOTHER_PRIMARY_USED_THIS_ROUND])) || 0
        )
        const ownerIniStart = Number(
          String(m.initiative ?? '')
            .trim()
            .replace(',', '.')
        )
        const mechStart = readLhMechanics(m)
        const commitIniOpt = Number.isFinite(Number(o.commitIni))
          ? Number(o.commitIni)
          : undefined
        if (Number.isFinite(commitIniOpt)) {
          m[LH_COMMIT_INI] = commitIniOpt
        } else if (Number.isFinite(ownerIniStart)) {
          m[LH_COMMIT_INI] = ownerIniStart
        }
        const priorRaw = priorKrSpendRawForLhFreeze(
          itemId,
          stampsAtCommit,
          liveMother
        )
        m[LH_COMMIT_KR_PRIOR_SPEND] = freezeLhCommitKrPriorSpendFromLive(
          ownerIniStart,
          mechStart.actionsPerKr,
          mechStart.triggerIniStep,
          commitIniOpt,
          priorRaw
        )
      }
    }
  })

  const itemsAfter = await OBR.scene.items.getItems()
  const itemAfter = itemsAfter.find((i) => i.id === itemId)
  if (!canEditSceneItem(itemAfter)) return

  // L.H. von der 2.A.-Wurzel (n.A., nicht T0): Padlock schließen und ZAO-Slot
  // „lh“ wieder geladen — sonst verschwindet die Wurzel vor KR-Reset (ephemeral)
  // und der Pie-Slot bleibt verbraucht.
  if (n > 0) {
    const mAfter = itemAfter.metadata?.[TRACKER_ITEM_META_KEY]
    const commitIniStored = mAfter?.[LH_COMMIT_INI]
    const commitN = Number(commitIniStored)
    const ownerIni = Number(
      String(mAfter?.initiative ?? '')
        .trim()
        .replace(',', '.')
    )
    if (
      Number.isFinite(commitN) &&
      Number.isFinite(ownerIni) &&
      commitN !== ownerIni
    ) {
      try {
        const metaFull = mAfter || {}
        const p0 = normalizePhases(metaFull.phases)
        const links = p0.links
        const ownerIniStr = String(metaFull.initiative ?? '')
        let targetId = null
        const roots = sortedLinksForLayout(links).filter(
          (l) =>
            l.parentId === null &&
            !l.heroExtra &&
            l.lhEnd !== true
        )
        for (const r of roots) {
          const hook = hookIniForLink(r.id, ownerIniStr, links)
          if (Number.isFinite(hook) && hook === commitN) {
            targetId = r.id
            break
          }
        }
        if (targetId) {
          await patchItemPhases(itemId, (p) => ({
            ...p,
            links: p.links.map((l) =>
              l.id === targetId ? { ...l, expiresNextRound: false } : l
            ),
          }))
          try {
            await patchZaoSlot(itemId, targetId, { kind: 'lh', marks: 1 })
          } catch {
            /* nicht kritisch */
          }
        }
      } catch {
        /* nicht kritisch */
      }
    }
  }

  if (n > 0 && getCombat().started) {
    await OBR.scene.items.updateItems([itemId], (drafts) => {
      for (const d of drafts) {
        const m = d.metadata[TRACKER_ITEM_META_KEY]
        if (m) ensureLhEndRootForCommitRound(m, round)
      }
    })
  }

  // Neue Mechanik: L.H.-Start erzeugt KEINE 2.A.-Wurzel mehr. Die L.H. läuft
  // passiv ab; ein temporäres n.A.-Objekt wird – falls nötig – erst zu Beginn
  // jener KR erzeugt, in der die L.H. endet (siehe applyLhKrStartObjects in
  // longHandlung.js). Bis dahin füllt sich nur der Pie am Mutter-Stern.

  // Stempel: laufende L.H. erzeugt erst beim manuellen Abschluss-Stempel
  // eine Linie. Bestehende L.H.-Stempel dieses Tokens werden hier bereinigt
  // (entweder ganz oder nur am angegebenen Phasen-Anker).
  if (
    Object.prototype.hasOwnProperty.call(o, 'stampPhaseLinkId') &&
    o.stampPhaseLinkId !== null
  ) {
    void clearKrLhStampsForItem(itemId, o.stampPhaseLinkId)
  } else {
    void clearKrLhStampsForItem(itemId)
  }
  notifyLhCommitRenderFlush()
  }

  return trackLhLifecyclePromise(run())
}

/**
 * Komfort-Wrapper: laufende L.H. abbrechen (Abbrechen-Button).
 * @param {string} itemId
 */
export async function cancelLh(itemId) {
  await cancelLhAndRestoreHeroCombatDefault(itemId)
}

/**
 * L.H. abbrechen und Held auf lokalen Kampfstart-Default zurücksetzen
 * (wie × am L.H.-Feld; auch für Umwandel-Pfeile während laufender L.H.).
 *
 * @param {string} itemId
 */
export async function cancelLhAndRestoreHeroCombatDefault(itemId) {
  await startOrCancelLh(itemId, '')
}

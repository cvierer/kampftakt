import OBR from '@owlbear-rodeo/sdk'
import { scheduleTurnActionMapRefresh } from './heroActionLabel.js'
import { collectSortedParticipants } from './participants.js'
import {
  buildCombatTurnSteps,
  clearAllRootPhaseLinksInScene,
  clearEphemeralExtraIniRows,
  combatPatchForStep,
  findCombatStepIndex,
  findCombatStepIndexLoose,
  isStampableCombatStep,
  ROUND_END_STEP_ID,
  ROUND_START_STEP_ID,
} from './phaseLinks.js'
import {
  beginCombatNavMutation,
  endCombatNavMutation,
  getCombat,
  getIniTieOrder,
  onCombatChange,
  patchCombat,
  RESET_ROUND_INTRO,
} from './combatRoom.js'
import { awaitLhLifecycleIdle } from './lhEngine.js'
import { getNavStepsCache } from './navActivePhaseLink.js'
import { getTrackedParticipantIds } from './listState.js'
import {
  hasPrimaryActionStampAtCombatStep,
  resetAllKrCountersInScene,
  resetAllTrackerStateForCombatStart,
} from './krCounters.js'
import { clearCombatStartHeroSessionVisuals } from './krCombatMarks.js'
import { applyLhKrStartObjects } from './longHandlung.js'
import { getManualIniTieOverridePairs } from './manualIniTieOverrides.js'
import { clearCombatLog } from './combatLog.js'
import { autoStampForCombatStep } from './combatAutoStamp.js'
import {
  isCombatAtRoundEndMarker,
} from './combatRoundNav.js'
import { askYesNo, isConfirmDialogOpen } from './confirmDialog.js'
import { resetHeroModsForCombat } from './heroModCombat.js'
import { applyAllPendingIni } from './iniPending.js'
import {
  clearNavProgress,
  markRoundStarted,
  markStepDone,
  wasRoundStarted,
  wasStepDone,
} from './navProgress.js'
import {
  forgetNavOrder,
  rememberedNeighbor,
  rememberNavOrder,
} from './navOrderMemory.js'
import { cleanupRoomOrderData, warnIfRoomNearlyFull } from './roomStorage.js'
import { rememberStarChains } from './starChain.js'

async function combatTurnSteps() {
  const c = getCombat()
  const cached = getNavStepsCache()
  if (c.started && Array.isArray(cached) && cached.length > 0) {
    return cached
  }
  let items = await OBR.scene.items.getItems()
  if (!items?.length) {
    await new Promise((r) => setTimeout(r, 0))
    items = await OBR.scene.items.getItems()
  }
  const tieOrder = getIniTieOrder()
  const rows = collectSortedParticipants(
    items,
    tieOrder,
    getManualIniTieOverridePairs()
  )
  const combatRound = c.started ? c.round : null
  return buildCombatTurnSteps(rows, items, tieOrder, combatRound)
}

/**
 * Auto-Stempel der Primaer-Aktion am aktuellen Schritt. KEIN Wechsel auf einen
 * Reaktions-Substep mehr: Navigation springt im selben Klick direkt zum
 * naechsten Objekt (siehe applyCombatNext). Reaktionen werden manuell auf der
 * Mutterzeile gestempelt; ein dedizierter Reaktions-Zwischenschritt entfaellt.
 */
async function maybeAutoStampAtCurrentStep(cur, c) {
  if (!isStampableCombatStep(cur)) return false
  if (hasPrimaryActionStampAtCombatStep(c)) return false
  let stamped = await autoStampForCombatStep(cur)
  if (!stamped && cur?.id) {
    await OBR.scene.items.getItems([cur.id])
    stamped = await autoStampForCombatStep(cur)
  }
  return Boolean(stamped)
}

function isTypingTarget(el) {
  if (!el || !(el instanceof Element)) return false
  return Boolean(
    el.closest('input, textarea, select, [contenteditable="true"]')
  )
}

/** Stempelt beim ersten Durchlauf die Aktion und schaltet zum nächsten Zug. */
async function moveToStep(cur, combat, nextStep) {
  if (!wasStepDone(combat)) await maybeAutoStampAtCurrentStep(cur, combat)
  markStepDone(combat)
  await patchCombat({ ...combatPatchForStep(nextStep), round: combat.round })
}

/** Die aktive Zeile ist nicht auffindbar: ab Rundenbeginn weiter statt hängen. */
async function restartAtRoundStart(steps) {
  const start = steps.find((s) => s.kind === 'roundStart')
  if (!start) return
  await patchCombat({ ...combatPatchForStep(start), round: getCombat().round })
  void OBR.notification?.show(
    'Die aktive Zeile gibt es nicht mehr. Weiter ab Beginn der Kampfrunde.',
    'WARNING'
  )
}

function errorReason(err) {
  const text = String(
    err?.message ?? err?.error?.message ?? err?.error?.name ?? err
  )
  if (/took longer than/i.test(text)) return 'Owlbear antwortet nicht'
  if (/rate.?limit/i.test(text)) return 'zu viele Änderungen kurz nacheinander'
  return text.slice(0, 80)
}

const combatPosition = () => {
  const c = getCombat()
  return [
    c.started,
    c.round,
    c.roundIntroPending,
    c.currentItemId,
    c.currentPhaseLinkId,
  ].join('|')
}

/**
 * Fehler sichtbar machen. Erneut klicken soll die SL nur, wenn nicht schon
 * weitergeschaltet wurde, sonst überspringt sie einen Zug.
 */
async function reportingErrors(fn) {
  const before = combatPosition()
  try {
    await fn()
  } catch (err) {
    console.error('[kampftakt] Kampfsteuerung', err)
    const advice =
      combatPosition() === before
        ? 'Nicht gespeichert. Bitte erneut versuchen.'
        : 'Weitergeschaltet, aber nicht alles gespeichert. Bitte Anzeige prüfen.'
    void OBR.notification?.show(`${advice} (${errorReason(err)})`, 'ERROR')
  }
}

/** Navigationsuntergrenze: nicht vor „Beginn der Kampfrunde 1“. */
function isAtFirstRoundStart(c) {
  return (
    c.started &&
    !c.roundIntroPending &&
    c.round === 1 &&
    c.currentItemId === ROUND_START_STEP_ID &&
    (typeof c.currentPhaseLinkId !== 'string' || !c.currentPhaseLinkId)
  )
}

async function beginRoundIntroFromCombat(combat) {
  const markerStep = { kind: 'roundStart', id: ROUND_START_STEP_ID }
  await patchCombat({
    roundIntroPending: true,
    roundIntroPrevRound: combat.round,
    roundIntroPrevItemId: combat.currentItemId,
    roundIntroPrevPhaseLinkId: combat.currentPhaseLinkId,
    ...combatPatchForStep(markerStep),
  })
}

/**
 * @param {Awaited<ReturnType<typeof combatTurnSteps>>} steps
 * @param {ReturnType<typeof getCombat>} combat
 */
async function advanceCombatFromResolvedStep(steps, combat, stepIdx) {
  if (stepIdx < 0 || stepIdx >= steps.length) return false
  const nextIdx = (stepIdx + 1) % steps.length
  const atRoundEnd = steps[stepIdx]?.kind === 'roundEnd'
  if (atRoundEnd && nextIdx === 0) {
    await beginRoundIntroFromCombat(combat)
    return true
  }
  const cur = steps[stepIdx]
  // Stempel + Weiterschalten in EINEM Klick (kein Reaktions-Zwischenschritt).
  await moveToStep(cur, combat, steps[nextIdx])
  return true
}

export async function setupCombatControls(root) {
  if (!root) {
    return { refreshBar: () => {}, cleanup: () => {} }
  }

  const role = await OBR.player.getRole()
  const isGm = role === 'GM'

  const btnToggle = root.querySelector('[data-combat-toggle]')
  const btnPrev = root.querySelector('[data-combat-prev]')
  const btnNext = root.querySelector('[data-combat-next]')
  const krLabel = root.querySelector('[data-combat-kr]')

  const setGmDisabled = (btn, disabled) => {
    if (!btn) return
    btn.disabled = disabled
    btn.title = !isGm ? 'Nur Spielleitung' : ''
  }

  const refreshBar = () => {
    const c = getCombat()
    const ids = getTrackedParticipantIds()

    if (krLabel) {
      /* Zwischen zwei Runden: die kommende, wie in der Liste. */
      const round = !c.roundIntroPending
        ? c.round
        : (c.roundIntroPrevRound >= 1 ? c.roundIntroPrevRound : c.round) + 1
      krLabel.hidden = !c.started
      krLabel.textContent = c.started ? `KR ${round}` : ''
    }

    if (btnNext) {
      btnNext.title =
        c.started && c.roundIntroPending
          ? 'Neue Kampfrunde bestätigen (Zug: Beginn der Kampfrunde)'
          : ''
    }

    const canNav = isGm && c.started && ids.length > 0
    const atFirstRoundStart = isAtFirstRoundStart(c)
    setGmDisabled(btnToggle, !isGm || (!c.started && ids.length === 0))
    if (btnToggle) {
      const toggleLabel = c.started ? 'Kampfrunde beenden' : 'Kampfrunde starten'
      btnToggle.textContent = c.started ? 'Beenden' : 'Starten'
      btnToggle.setAttribute('aria-label', toggleLabel)
      if (isGm) btnToggle.title = toggleLabel
    }
    setGmDisabled(btnPrev, !canNav || atFirstRoundStart)
    setGmDisabled(btnNext, !canNav)
    if (btnPrev && isGm && canNav) {
      btnPrev.title = atFirstRoundStart
        ? 'Beginn der Kampfrunde 1'
        : 'Vorheriger Zug (Aktionen bleiben unverändert)'
    }
    if (btnNext && isGm && canNav && !c.roundIntroPending) {
      btnNext.title = 'Nächster Zug'
    }
  }

  const applyCombatStartStop = async () => {
    const c = getCombat()
    if (c.started) {
      if (!(await askYesNo('Möchten Sie den Kampf wirklich beenden?'))) return
      // Kampfende: alle 2.A.-Objekte aller Tokens löschen und die komplette
      // Tracker-Aktivität (L.H., Paare, ZAO-Slots, Zähler, Stempel) auf den
      // Standard zurücksetzen. So startet der nächste Kampf wieder
      // vollständig mit den Standard-Positionen (Angriff + Abwehr).
      try {
        await clearAllRootPhaseLinksInScene()
      } catch {
        /* ignore */
      }
      try {
        await resetAllTrackerStateForCombatStart()
      } catch {
        /* ignore */
      }
      try {
        await resetHeroModsForCombat({ removeTimed: true })
      } catch {
        /* ignore */
      }
      try {
        await cleanupRoomOrderData()
      } catch {
        /* ignore */
      }
      await patchCombat({
        started: false,
        round: 1,
        currentItemId: null,
        currentPhaseLinkId: null,
        ...RESET_ROUND_INTRO,
      })
      clearNavProgress()
      forgetNavOrder()
      return
    }
    const steps = await combatTurnSteps()
    if (steps.length === 0) return
    // Kampfstart: vor dem Festlegen des ersten Schrittes alle 2.A.-Objekte
    // und Tracker-Zustände zurücksetzen. Die `combatTurnSteps`-Liste oben
    // wurde noch auf dem alten (evtl. dreckigen) Stand gebaut — das ist
    // unkritisch, da der erste Schritt anschließend im sauberen Zustand
    // gesetzt wird.
    try {
      await clearAllRootPhaseLinksInScene()
    } catch {
      /* ignore */
    }
    await resetAllTrackerStateForCombatStart({ restoreHeroExtraZat: true })
    try {
      await resetHeroModsForCombat({ removeTimed: false })
    } catch {
      /* ignore */
    }
    try {
      await applyAllPendingIni(1)
    } catch {
      /* ignore */
    }
    clearCombatStartHeroSessionVisuals()
    clearCombatLog()
    const freshSteps = await combatTurnSteps()
    const firstStep = freshSteps[0] ?? steps[0]
    await patchCombat({
      started: true,
      round: 1,
      ...RESET_ROUND_INTRO,
      ...combatPatchForStep(firstStep),
    })
    clearNavProgress()
    markRoundStarted(1)
    await rememberCurrentOrder()
    await warnIfRoomNearlyFull()
  }

  const rememberCurrentOrder = async () => {
    const steps = await combatTurnSteps()
    await rememberNavOrder(getCombat(), steps)
  }

  let combatNavChain = Promise.resolve()

  /** @param {() => Promise<void>} fn */
  const enqueueCombatNav = (fn) => {
    combatNavChain = combatNavChain.then(() => reportingErrors(fn))
    return combatNavChain
  }

  const applyCombatNextCore = async () => {
    try {
    await awaitLhLifecycleIdle()
    const c0 = getCombat()
    if (c0.started && c0.roundIntroPending) {
      let stepsCommit = await combatTurnSteps()
      if (stepsCommit.length === 0) {
        await new Promise((r) => setTimeout(r, 0))
        stepsCommit = await combatTurnSteps()
        if (stepsCommit.length === 0) {
          return
        }
      }
      const targetRound =
        typeof c0.roundIntroPrevRound === 'number' && c0.roundIntroPrevRound >= 1
          ? c0.roundIntroPrevRound + 1
          : c0.round + 1
      /* Vor dem Auffüllen ist der Raumspeicher am vollsten. */
      await warnIfRoomNearlyFull()
      // Schon begonnene Runde (nach „Zurück“): nur dorthin wechseln.
      const revisit = wasRoundStarted(targetRound)
      beginCombatNavMutation()
      try {
        if (!revisit) {
          await rememberStarChains(targetRound)
          await clearEphemeralExtraIniRows()
        }
      } finally {
        endCombatNavMutation()
      }
      const nextStep = stepsCommit.find((s) => s.kind === 'roundStart') ?? null
      if (!nextStep) {
        await patchCombat({
          started: false,
          round: 1,
          currentItemId: null,
          currentPhaseLinkId: null,
          ...RESET_ROUND_INTRO,
        })
        return
      }
      await patchCombat(
        {
          ...RESET_ROUND_INTRO,
          ...combatPatchForStep(nextStep),
          round: targetRound,
        },
        { keepRows: revisit }
      )
      if (revisit) return
      try {
        await resetAllKrCountersInScene({ targetRound })
      } catch (err) {
        /* Zurück zum offenen Rundenwechsel, damit „Weiter“ neu auffüllt. */
        await patchCombat(c0)
        throw err
      }
      markRoundStarted(targetRound)
      try {
        await applyAllPendingIni(targetRound)
      } catch {
        /* ignore */
      }
      // KR-Beginn-Hook: temporaere n.A.-Objekte fuer Tokens anlegen, deren
      // L.H. in dieser KR endet (siehe applyLhKrStartObjects). Stille
      // Fehler akzeptieren, damit ein Hick im Tracker nicht die Navigation
      // blockiert.
      try {
        await applyLhKrStartObjects(targetRound)
      } catch {
        /* ignore */
      }
      return
    }

    let steps = await combatTurnSteps()
    const c = getCombat()
    if (steps.length === 0) {
      await new Promise((r) => setTimeout(r, 0))
      steps = await combatTurnSteps()
      if (steps.length === 0) {
        // Transient leerer Steps-Snapshot (OBR nach L.H.-Umwandel): nicht
        // started:false — nächster Weiter-Versuch nach Szene-Sync.
        return
      }
    }
    const remembered = await rememberedNeighbor(c, steps, 1)
    if (remembered) {
      const cur = steps[findCombatStepIndex(steps, c)] ?? null
      await moveToStep(cur, c, remembered)
      return
    }
    const idx = findCombatStepIndex(steps, c)
    if (idx < 0) {
      if (isCombatAtRoundEndMarker(c)) {
        await beginRoundIntroFromCombat(c)
        return
      }
      let resolvedIdx = findCombatStepIndexLoose(steps, c)
      if (resolvedIdx >= 0) {
        if (await advanceCombatFromResolvedStep(steps, c, resolvedIdx)) {
          return
        }
      }
      await new Promise((r) => setTimeout(r, 0))
      const stepsRetry = await combatTurnSteps()
      const cRetry = getCombat()
      let idxRetry = findCombatStepIndex(stepsRetry, cRetry)
      if (stepsRetry.length === 0) return
      if (idxRetry < 0) {
        if (isCombatAtRoundEndMarker(cRetry)) {
          await beginRoundIntroFromCombat(cRetry)
          return
        }
        idxRetry = findCombatStepIndexLoose(stepsRetry, cRetry)
        if (idxRetry < 0) {
          await restartAtRoundStart(stepsRetry)
          return
        }
      }
      if (await advanceCombatFromResolvedStep(stepsRetry, cRetry, idxRetry)) {
        return
      }
      return
    }
    const nextIdx = (idx + 1) % steps.length
    const atRoundEnd = steps[idx]?.kind === 'roundEnd'

    if (atRoundEnd && nextIdx === 0) {
      await beginRoundIntroFromCombat(c)
      return
    }

    const cur = steps[idx]
    // Stempel + Weiterschalten in EINEM Klick (kein Reaktions-Zwischenschritt).
    await moveToStep(cur, c, steps[nextIdx])
    } finally {
      await rememberCurrentOrder()
      scheduleTurnActionMapRefresh()
    }
  }

  const applyCombatNext = () => enqueueCombatNav(applyCombatNextCore)

  const applyCombatPrevCore = async () => {
    try {
    await awaitLhLifecycleIdle()
    const cIntro = getCombat()
    if (cIntro.started && cIntro.roundIntroPending) {
      await patchCombat({
        ...RESET_ROUND_INTRO,
        currentItemId:
          typeof cIntro.roundIntroPrevItemId === 'string'
            ? cIntro.roundIntroPrevItemId
            : null,
        currentPhaseLinkId:
          typeof cIntro.roundIntroPrevPhaseLinkId === 'string'
            ? cIntro.roundIntroPrevPhaseLinkId
            : null,
      })
      return
    }

    const steps = await combatTurnSteps()
    const c = getCombat()
    if (steps.length === 0) {
      // siehe applyCombatNext: kein automatischer started:false-Fallback.
      return
    }
    // „Zurück“ ist reine Navigation: Aktionen und Stempel bleiben, wie sie
    // sind. Zurückgenommen wird von Hand (Rechtsklick auf den Stempel).
    const goPrev = async (curSteps, curCombat, fromIdx) => {
      if (isAtFirstRoundStart(curCombat)) return
      const prevIdx = (fromIdx - 1 + curSteps.length) % curSteps.length
      let round = curCombat.round
      if (fromIdx === 0 && prevIdx === curSteps.length - 1) {
        markRoundStarted(curCombat.round)
        round = Math.max(1, curCombat.round - 1)
      }
      await patchCombat({
        ...combatPatchForStep(curSteps[prevIdx]),
        round,
      })
    }

    const remembered = await rememberedNeighbor(c, steps, -1)
    if (remembered) {
      await patchCombat({ ...combatPatchForStep(remembered), round: c.round })
      return
    }
    const idx = findCombatStepIndex(steps, c)
    if (idx < 0) {
      let resolvedIdx = findCombatStepIndexLoose(steps, c)
      if (resolvedIdx >= 0) {
        await goPrev(steps, c, resolvedIdx)
        return
      }
      // Wie applyCombatNext: einen Tick warten, neu ziehen.
      await new Promise((r) => setTimeout(r, 0))
      const stepsRetry = await combatTurnSteps()
      const cRetry = getCombat()
      let idxRetry = findCombatStepIndex(stepsRetry, cRetry)
      if (stepsRetry.length === 0) return
      if (idxRetry < 0) {
        idxRetry = findCombatStepIndexLoose(stepsRetry, cRetry)
        if (idxRetry < 0) {
          await restartAtRoundStart(stepsRetry)
          return
        }
      }
      await goPrev(stepsRetry, cRetry, idxRetry)
      return
    }
    await goPrev(steps, c, idx)
    } finally {
      await rememberCurrentOrder()
      scheduleTurnActionMapRefresh()
    }
  }

  const applyCombatPrev = () => enqueueCombatNav(applyCombatPrevCore)

  btnToggle?.addEventListener(
    'click',
    () => void reportingErrors(applyCombatStartStop)
  )

  btnNext?.addEventListener('click', () => void applyCombatNext())

  btnPrev?.addEventListener('click', () => void applyCombatPrev())

  const onCombatKeyDown = (e) => {
    if (!isGm || isConfirmDialogOpen()) return
    if (isTypingTarget(e.target)) return
    const c = getCombat()
    const canNav = c.started && getTrackedParticipantIds().length > 0
    if (!canNav) return
    /* Gehaltene Taste schaltet nur einmal, sonst stauen sich die Schreibvorgänge. */
    if (e.repeat && e.key.startsWith('Arrow')) {
      e.preventDefault()
      return
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      e.preventDefault()
      void applyCombatNext()
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      e.preventDefault()
      void applyCombatPrev()
    }
  }
  document.addEventListener('keydown', onCombatKeyDown)

  // onCombatChange: Kampf, Aktions-Stempel und combatActionRedo → Bar inkl. KR1-Undo-Disable
  const unsub = onCombatChange(refreshBar)
  refreshBar()

  return {
    refreshBar,
    cleanup: () => {
      unsub()
      document.removeEventListener('keydown', onCombatKeyDown)
    },
  }
}

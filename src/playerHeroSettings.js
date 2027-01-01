/**
 * Spieler-Teil des Helden-Einstellungsfensters (Reiter „Aktionen“, „LE & Tod“, „Distanzen“).
 * Schreibt ausschließlich die hier aufgeführten Felder und davon nur die
 * geänderten, damit Werte der Spielleitung nicht überschrieben werden.
 */
import OBR from '@owlbear-rodeo/sdk'
import { getCombat, onCombatChange, patchActionStamps } from './combatRoom.js'
import { canEditSceneItem } from './editAccess.js'
import {
  PLAYER_PA_AT_PENALTY_OPTIONS,
  PLAYER_UNFAEHIG_OPTIONS,
  PLAYER_ZAT_PENALTY_OPTIONS,
  readPlayerSettingsAllowed,
} from './heroPlayerSettingsData.js'
import { mountDistSettingsUi } from './heroDistSettingsUi.js'
import {
  readSharedHeroValues,
  SHARED_HERO_SETTINGS,
} from './heroSharedSettings.js'
import { refreshAutoBundlesForItem } from './heroAutoMods.js'
import { HERO_EX_KO } from './heroExMetaKeys.js'
import { patchRestoreHeroExtraZao } from './krCounters.js'
import { KR_ZAO_SLOTS } from './krMetaKeys.js'
import { getRoomSettings } from './roomSettings.js'
import { TRACKER_ITEM_META_KEY } from './participants.js'
import { finalizePhasesWithOrderedRoots, normalizePhases } from './phaseLinks.js'

const PA_AT_HINT =
  'ggf. nicht möglich bei Schildkampf oder bestimmten Waffengattungen'

export function buildPlayerHeroSettingsPageHtml() {
  return `
      <div data-kset-page="spieler-aktionen" data-kset-page-label="Aktionen" data-kampf-hero-player-only hidden>
        <div class="kset-group">
          <h3 class="kset-group__title">Zusatzaktionen</h3>
          <p class="kampf-settings-panel__microhint" data-player-locked hidden>Von der Spielleitung gesperrt.</p>
          <div class="kset-check">
            <label class="kampf-settings-checkbox-label">
              <input type="checkbox" data-player-zat />
              <span><strong>Zusätzliche Attacke</strong></span>
            </label>
          </div>
          <p class="kampf-settings-panel__microhint" data-player-zat-hint hidden></p>
          <div class="kset-field" data-player-zat-penalty-row>
            <label class="kset-field__label" for="kampf-player-zat-penalty">Erschwernis für zusätzliche Attacke</label>
            <select id="kampf-player-zat-penalty" class="init-row-extra-input init-row-extra-select" data-player-zat-penalty></select>
          </div>
          <div class="kset-check">
            <label class="kampf-settings-checkbox-label">
              <input type="checkbox" data-player-par />
              <span><strong>Zusätzliche Parade</strong></span>
            </label>
          </div>
          <p class="kampf-settings-panel__microhint" data-player-par-hint hidden></p>
          <fieldset class="kampf-settings-convert-announce" data-player-split>
            <legend class="kampf-settings-convert-announce__legend">Parade aufspalten</legend>
            <label class="kampf-settings-radio-label">
              <input type="radio" name="kampf-player-abw-split" value="0" />
              <span><strong>Aus</strong></span>
            </label>
            <label class="kampf-settings-radio-label">
              <input type="radio" name="kampf-player-abw-split" value="2" />
              <span><strong>/2 (zwei Teilparaden)</strong></span>
            </label>
            <label class="kampf-settings-radio-label">
              <input type="radio" name="kampf-player-abw-split" value="3" />
              <span><strong>/3 (drei Teilparaden)</strong></span>
            </label>
          </fieldset>
          <p class="kampf-settings-panel__microhint" data-abw-split-hint hidden></p>
          <p class="kampf-settings-panel__microhint" data-player-extra-note hidden>Pro Kampfrunde ist nur eine davon nutzbar: Attacke oder Parade.</p>
          <div class="kset-check" title="${PA_AT_HINT}">
            <label class="kampf-settings-checkbox-label">
              <input type="checkbox" data-player-paat />
              <span><strong>PA→AT: Parade in Attacke umwandeln erlauben</strong></span>
            </label>
          </div>
          <div class="kset-field" data-player-paat-penalty-row>
            <label class="kset-field__label" for="kampf-player-paat-penalty">AT-Erschwernis bei Umwandlung</label>
            <select id="kampf-player-paat-penalty" class="init-row-extra-input init-row-extra-select" data-player-paat-penalty></select>
          </div>
        </div>
        <div class="kset-group">
          <h3 class="kset-group__title">Umwandlung</h3>
          <fieldset class="kampf-settings-convert-announce">
            <legend class="kampf-settings-convert-announce__legend">Ansage-Regel: Bis wann kann der Held Aktionen und Reaktionen umwandeln?</legend>
            <label class="kampf-settings-radio-label">
              <input type="radio" name="kampf-player-convert" value="none" />
              <span><strong>Nur bei Beginn und Ende der Kampfrunde</strong></span>
            </label>
            <label class="kampf-settings-radio-label">
              <input type="radio" name="kampf-player-convert" value="firstPhase" />
              <span><strong>Bis einschließlich erster INI-Phase</strong></span>
            </label>
            <label class="kampf-settings-radio-label">
              <input type="radio" name="kampf-player-convert" value="entireRound" />
              <span><strong>Gesamte Kampfrunde</strong></span>
            </label>
          </fieldset>
          <p class="kampf-settings-panel__microhint" data-player-convert-hint hidden></p>
        </div>
      </div>
      <div data-kset-page="spieler-zustand" data-kset-page-label="LE &amp; Tod" data-kampf-hero-player-only hidden>
        <div class="kset-group">
          <h3 class="kset-group__title">LE &amp; Zustand</h3>
          <p class="kampf-settings-panel__microhint" data-player-state-hint hidden></p>
          <div class="kset-check" title="Schaltet nur die LE-Grenze. Die dritte Wunde und AU 0 machen weiterhin unfähig.">
            <label class="kampf-settings-checkbox-label">
              <input type="checkbox" data-player-unf />
              <span><strong>Auto-Mod „unfähig“</strong></span>
            </label>
          </div>
          <div class="kset-field" data-player-unf-row>
            <label class="kset-field__label" for="kampf-player-unf-threshold">Schwelle „unfähig“</label>
            <select id="kampf-player-unf-threshold" class="init-row-extra-input init-row-extra-select" data-player-unf-threshold></select>
          </div>
          <fieldset class="kampf-settings-convert-announce">
            <legend class="kampf-settings-convert-announce__legend">Todesregel</legend>
            <label class="kampf-settings-radio-label">
              <input type="radio" name="kampf-player-death" value="lt0" />
              <span><strong>Tod bei LE ≤ 0</strong></span>
            </label>
            <label class="kampf-settings-radio-label">
              <input type="radio" name="kampf-player-death" value="minusKo" />
              <span><strong>Tod bei LE unter −KO</strong></span>
            </label>
            <label class="kampf-settings-radio-label">
              <input type="radio" name="kampf-player-death" value="minusOnePointFiveKo" />
              <span><strong>Tod bei LE unter −1,5 KO</strong></span>
            </label>
          </fieldset>
          <p class="kampf-settings-panel__microhint" data-player-death-hint hidden></p>
        </div>
      </div>
      <div data-kset-page="spieler-karte" data-kset-page-label="Distanzen" data-kampf-hero-player-only hidden>
        <div data-player-dist></div>
      </div>
  `
}

function setShown(node, shown) {
  node.hidden = !shown
  node.style.display = shown ? '' : 'none'
}

/** Ein abweichender Wert der SL bleibt als eigene Option sichtbar. */
function fillSelect(select, options, value) {
  const values = options.includes(value)
    ? options
    : [...options, value].sort((a, b) => a - b)
  /* Nicht unnötig neu aufbauen: eine offene Auswahlliste würde zuklappen. */
  if ([...select.options].map((o) => o.value).join() === values.join()) {
    select.value = String(value)
    return
  }
  select.replaceChildren(
    ...values.map((v) => {
      const opt = document.createElement('option')
      opt.value = String(v)
      opt.textContent = options.includes(v) ? String(v) : `${v} (von SL)`
      return opt
    })
  )
  select.value = String(value)
}

/**
 * z.AT abwählen: nur die eigenen 'ang'-Wurzeln samt Slots entfernen.
 *
 * @param {Record<string, unknown>} m
 * @returns {string[]} entfernte Link-IDs
 */
function removeZatRoots(m) {
  const phases = normalizePhases(m.phases)
  const dropIds = phases.links
    .filter((l) => l.parentId === null && l.heroExtra === 'ang')
    .map((l) => l.id)
  if (dropIds.length === 0) return dropIds
  m.phases = finalizePhasesWithOrderedRoots(m, {
    ...phases,
    links: phases.links.filter((l) => !dropIds.includes(l.id)),
  })
  const slots = { ...(m[KR_ZAO_SLOTS] ?? {}) }
  for (const id of dropIds) delete slots[id]
  m[KR_ZAO_SLOTS] = slots
  return dropIds
}

/**
 * @param {string} itemId
 * @param {ReturnType<typeof readSharedHeroValues>} initial
 * @param {ReturnType<typeof readSharedHeroValues>} draft
 */
async function writePlayerValues(itemId, initial, draft) {
  const changed = Object.keys(SHARED_HERO_SETTINGS).filter(
    (key) => draft[key] !== initial[key]
  )
  if (changed.length === 0) return
  const items = await OBR.scene.items.getItems([itemId])
  const item = items.find((i) => i.id === itemId)
  if (!item || !canEditSceneItem(item)) return

  const written = new Set()
  /** @type {string[]} */
  let droppedLinkIds = []
  await OBR.scene.items.updateItems([itemId], (drafts) => {
    for (const d of drafts) {
      const m = d.metadata[TRACKER_ITEM_META_KEY]
      if (!m || !readPlayerSettingsAllowed(m)) continue
      for (const key of changed) {
        const def = SHARED_HERO_SETTINGS[key]
        /* Im Kampf gesperrt: Neuaufbau würde Ladungen wieder auffüllen. */
        if (def.lockedInCombat && getCombat().started) continue
        if (def.lockedWhile?.(getCombat())) continue
        if (def.playerMayWrite && !def.playerMayWrite(m, draft[key])) continue
        def.write(m, draft[key])
        written.add(key)
      }
      if (written.has('heroExtraAngCount') && draft.heroExtraAngCount === 0) {
        droppedLinkIds = removeZatRoots(m)
      }
    }
  })
  if (['unfaehigEnabled', 'unfaehigThreshold', 'deathMode'].some((k) => written.has(k))) {
    await refreshAutoBundlesForItem(itemId)
  }
  if (written.has('heroExtraAngCount') && draft.heroExtraAngCount > 0) {
    await patchRestoreHeroExtraZao(itemId)
  }
  const dropParade =
    written.has('heroExtraParCount') && draft.heroExtraParCount === 0
  if (droppedLinkIds.length > 0 || dropParade) {
    await patchActionStamps(
      (stamps) => {
        const entries = stamps.entries.filter(
          (e) =>
            e.itemId !== itemId ||
            !(droppedLinkIds.includes(e.zaoLinkId) || (dropParade && e.paradeExtra))
        )
        return { anchorId: entries.length > 0 ? stamps.anchorId : null, entries }
      },
      { skipGmCheck: true }
    )
  }
}

/** @param {HTMLElement} panelEl */
export function mountPlayerHeroSettings(panelEl) {
  const q = (sel) => panelEl.querySelector(sel)
  const zatCb = q('[data-player-zat]')
  const zatHint = q('[data-player-zat-hint]')
  const zatSel = q('[data-player-zat-penalty]')
  const zatRow = q('[data-player-zat-penalty-row]')
  const parCb = q('[data-player-par]')
  const parHint = q('[data-player-par-hint]')
  const splitRadios = [
    ...panelEl.querySelectorAll('input[name="kampf-player-abw-split"]'),
  ]
  const splitHint = q('[data-abw-split-hint]')
  const extraNote = q('[data-player-extra-note]')
  const paAtCb = q('[data-player-paat]')
  const paAtSel = q('[data-player-paat-penalty]')
  const paAtRow = q('[data-player-paat-penalty-row]')
  const convertRadios = [
    ...panelEl.querySelectorAll('input[name="kampf-player-convert"]'),
  ]
  const convertHint = q('[data-player-convert-hint]')
  const lockedHint = q('[data-player-locked]')
  const unfCb = q('[data-player-unf]')
  const unfSel = q('[data-player-unf-threshold]')
  const unfRow = q('[data-player-unf-row]')
  const deathRadios = [
    ...panelEl.querySelectorAll('input[name="kampf-player-death"]'),
  ]
  const deathHint = q('[data-player-death-hint]')
  const stateHint = q('[data-player-state-hint]')

  /** @type {{ initial: ReturnType<typeof readSharedHeroValues>, draft: ReturnType<typeof readSharedHeroValues>, allowed: boolean } | null} */
  let state = null

  const render = () => {
    if (!state) return
    const { draft, initial, allowed } = state
    const inCombat = Boolean(getCombat().started)
    const combatText = 'Während des Kampfs nicht änderbar.'
    const showHint = (node, text) => {
      node.textContent = text
      setShown(node, Boolean(text))
    }
    const renderCount = (cb, hint, key, plural) => {
      const fixed = initial[key] > 1
      cb.checked = draft[key] > 0
      cb.disabled = !allowed || fixed || inCombat
      showHint(
        hint,
        fixed
          ? `${initial[key]} zusätzliche ${plural}, von der SL festgelegt.`
          : inCombat && allowed
            ? combatText
            : ''
      )
    }
    renderCount(zatCb, zatHint, 'heroExtraAngCount', 'Attacken')
    renderCount(parCb, parHint, 'heroExtraParCount', 'Paraden')
    setShown(extraNote, draft.heroExtraAngCount > 0 && draft.heroExtraParCount > 0)
    setShown(zatRow, draft.heroExtraAngCount > 0)
    fillSelect(zatSel, PLAYER_ZAT_PENALTY_OPTIONS, draft.atPenaltyZat)
    zatSel.disabled = !allowed
    paAtCb.checked = draft.paAtAllowed
    paAtCb.disabled = !allowed
    setShown(paAtRow, draft.paAtAllowed)
    fillSelect(paAtSel, PLAYER_PA_AT_PENALTY_OPTIONS, draft.atPenaltyPaAt)
    paAtSel.disabled = !allowed
    for (const radio of convertRadios) {
      radio.checked = radio.value === draft.convertAnnounceMode
      radio.disabled = !allowed || inCombat
    }
    const lock = getRoomSettings().convertLockState
    showHint(
      convertHint,
      lock === 'open' || lock === 'closed'
        ? `Das Schloss in der Liste steht auf „${lock === 'open' ? 'offen' : 'geschlossen'}“. Die Ansage-Regel wirkt erst bei „Automatik“.`
        : inCombat && allowed
          ? combatText
          : ''
    )
    const splitBlocked = draft.heroExtraParCount > 0
    const splitLocked = SHARED_HERO_SETTINGS.abwSplit.lockedWhile(getCombat())
    for (const radio of splitRadios) {
      radio.checked = radio.value === String(splitBlocked ? 0 : draft.abwSplit)
      radio.disabled = !allowed || splitBlocked || splitLocked
    }
    showHint(
      splitHint,
      splitBlocked
        ? 'Nur ohne Zusätzliche Parade wählbar.'
        : splitLocked && allowed
          ? 'Nur bei Beginn und Ende der Kampfrunde änderbar.'
          : ''
    )
    setShown(lockedHint, !allowed)
    distUi.set(draft, !allowed)

    unfCb.checked = draft.unfaehigEnabled
    unfCb.disabled = !allowed || inCombat
    setShown(unfRow, draft.unfaehigEnabled)
    fillSelect(unfSel, PLAYER_UNFAEHIG_OPTIONS, draft.unfaehigThreshold)
    unfSel.disabled = !allowed || inCombat
    const deathFixed = initial.deathMode === 'lt0'
    for (const radio of deathRadios) {
      radio.checked = radio.value === draft.deathMode
      radio.disabled = !allowed || inCombat || deathFixed || radio.value === 'lt0'
    }
    showHint(
      stateHint,
      !allowed ? 'Von der Spielleitung gesperrt.' : inCombat ? combatText : ''
    )
    showHint(
      deathHint,
      deathFixed
        ? 'Von der Spielleitung festgelegt.'
        : state.hasKo
          ? ''
          : 'Ohne KO-Wert löst die Todesregel nicht aus.'
    )
  }

  const bind = (node, apply) => {
    node.addEventListener('change', () => {
      if (!state?.allowed) return
      apply(state.draft)
      render()
    })
  }
  bind(zatCb, (d) => {
    d.heroExtraAngCount = zatCb.checked ? 1 : 0
  })
  bind(parCb, (d) => {
    d.heroExtraParCount = parCb.checked ? 1 : 0
  })
  bind(zatSel, (d) => {
    d.atPenaltyZat = Number(zatSel.value)
  })
  bind(paAtCb, (d) => {
    d.paAtAllowed = paAtCb.checked
  })
  bind(paAtSel, (d) => {
    d.atPenaltyPaAt = Number(paAtSel.value)
  })
  for (const radio of splitRadios) {
    bind(radio, (d) => {
      d.abwSplit = Number(radio.value)
    })
  }
  for (const radio of convertRadios) {
    bind(radio, (d) => {
      d.convertAnnounceMode = radio.value
    })
  }
  bind(unfCb, (d) => {
    d.unfaehigEnabled = unfCb.checked
  })
  bind(unfSel, (d) => {
    d.unfaehigThreshold = Number(unfSel.value)
  })
  for (const radio of deathRadios) {
    bind(radio, (d) => {
      d.deathMode = radio.value
    })
  }
  const distUi = mountDistSettingsUi(q('[data-player-dist]') ?? document.createElement('div'), (values) => {
    if (state?.allowed) Object.assign(state.draft, values)
  })
  const offCombat = onCombatChange(render)

  return {
    /** @param {Record<string, unknown> | undefined} meta */
    open(meta) {
      distUi.reset()
      const values = readSharedHeroValues(meta)
      state = {
        initial: values,
        draft: { ...values },
        allowed: readPlayerSettingsAllowed(meta),
        hasKo: String(meta?.[HERO_EX_KO] ?? '').trim() !== '',
      }
      render()
    },
    /** Fremde Änderungen übernehmen, eigene ungespeicherte behalten. */
    sync(meta) {
      if (!state) return
      const current = readSharedHeroValues(meta)
      for (const key of Object.keys(current)) {
        if (state.draft[key] === state.initial[key]) {
          state.draft[key] = current[key]
        }
      }
      state.initial = current
      state.allowed = readPlayerSettingsAllowed(meta)
      state.hasKo = String(meta?.[HERO_EX_KO] ?? '').trim() !== ''
      render()
    },
    isAllowed: () => state?.allowed !== false,
    /** @param {string} itemId */
    async save(itemId) {
      if (!state?.allowed) return
      /* Kopien: `sync` darf den Stand während des Schreibens nicht ändern. */
      await writePlayerValues(itemId, { ...state.initial }, { ...state.draft })
    },
    reset() {
      state = null
    },
    destroy: offCombat,
  }
}

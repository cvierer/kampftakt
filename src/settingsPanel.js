import OBR from '@owlbear-rodeo/sdk'
import { BUILD_VERSION } from './buildVersion.js'
import { isGmSync } from './editAccess.js'
import {
  getRoomSettings,
  onRoomSettingsChange,
  patchRoomSettings,
} from './roomSettings.js'
import { mountSettingsTabs } from './settingsShell.js'

export const KAMPF_GEAR_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`

/**
 * Zahnrad neben der Kampfnavigation in der Titelzeile; nur für die SL sichtbar.
 * @param {HTMLElement | null} gearHost Eltern-Container (z. B. #kampf-settings-gear-host)
 * @returns {() => void} Aufräumen
 */
export function setupSettingsPanel(gearHost) {
  if (!gearHost) return () => {}

  const gear = document.createElement('button')
  gear.type = 'button'
  gear.className = 'kampf-settings-gear'
  gear.innerHTML = KAMPF_GEAR_ICON_SVG
  gear.title = 'Einstellungen'
  gear.setAttribute('aria-label', 'Einstellungen öffnen')
  gearHost.appendChild(gear)

  const backdrop = document.createElement('div')
  backdrop.className = 'kampf-settings-backdrop'
  backdrop.hidden = true
  backdrop.setAttribute('aria-hidden', 'true')
  backdrop.style.display = 'none'

  const panel = document.createElement('div')
  panel.className =
    'kampf-settings-panel kampf-settings-panel--shell'
  panel.setAttribute('role', 'dialog')
  panel.setAttribute('aria-modal', 'true')
  panel.setAttribute('aria-labelledby', 'kampf-settings-title')

  panel.innerHTML = `
    <div class="kampf-settings-panel__head">
      <h2 class="kampf-settings-panel__title" id="kampf-settings-title">Kampf-Einstellungen</h2>
      <p class="kampf-settings-panel__hint" data-kampf-settings-role-hint></p>
    </div>
    <div class="kampf-settings-panel__tabs" data-kset-tablist hidden></div>
    <div class="kampf-settings-panel__body" data-kset-pages>
      <div data-kset-page="raum" data-kset-page-label="Raum (SL)">
        <div class="kset-group">
          <h3 class="kset-group__title">Raum-Regeln</h3>
          <div class="kset-check" title="Bei INI über 20 bzw. 30 je eine zusätzliche Freie Aktion (höchstens 4). Genau 20 oder 30 zählt zur niedrigeren Stufe. Standard: an.">
            <label class="kampf-settings-checkbox-label">
              <input type="checkbox" data-kampf-setting-high-ini-fa />
              <span><strong>Hohe Initiative: mehr Freie Aktionen</strong></span>
            </label>
            <p class="kset-check__hint">Über INI 20: 3 F.A., über 30: 4 F.A.</p>
          </div>
          <div class="kset-check" title="Spieler sehen bei Kämpfern, die in der Liste über ihrem Helden stehen, Aktion und Reaktionsspeicher nur als „?“, bis diese an der Reihe sind. Zusatzzeilen bleiben stehen und zeigen dort ebenfalls nur „?“. Freie und verbrauchte Aktionen bleiben sichtbar.">
            <label class="kampf-settings-checkbox-label">
              <input type="checkbox" data-kampf-setting-conceal-announcements />
              <span><strong>Verdeckte Ansage</strong></span>
            </label>
            <p class="kset-check__hint">Pläne schnellerer Kämpfer verbergen. Standard: an.</p>
          </div>
          <div class="kset-check" title="Zeigt neben der INI, wer schon pariert oder eine Freie Aktion verbraucht hat. Standard: an.">
            <label class="kampf-settings-checkbox-label">
              <input type="checkbox" data-kampf-setting-show-action-stamps />
              <span><strong>Verbrauchte Paraden und freie Aktionen anzeigen</strong></span>
            </label>
          </div>
          <div class="kset-check" title="Ring unter jedem Helden auf der Karte: Farbe = Zeilenfarbe, Dreieck = Blickrichtung. Standard: an.">
            <label class="kampf-settings-checkbox-label">
              <input type="checkbox" data-kampf-setting-show-orientation-rings />
              <span><strong>Orientierungsringe auf der Karte</strong></span>
            </label>
          </div>
        </div>
        <div class="kset-group">
          <h3 class="kset-group__title">Längerfristige Handlungen</h3>
          <div class="kset-check" title="Zahlenfeld in der Kampfliste: Du gibst die Dauer ein, das Tool zählt die Aktionen mit und sperrt solange Parade und Umwandeln. Standard: aus.">
            <label class="kampf-settings-checkbox-label">
              <input type="checkbox" data-kampf-setting-show-lh-counter />
              <span><strong>L.H. mit fester Dauer (Zahl eingeben)</strong></span>
            </label>
          </div>
          <div class="kset-check" title="Zeigt 2, 3, 4 … am Stern, wenn sonstige Aktionen direkt aufeinander folgen. Nur Anzeige, sperrt nichts. Standard: an.">
            <label class="kampf-settings-checkbox-label">
              <input type="checkbox" data-kampf-setting-count-star-chain />
              <span><strong>Sonstige Aktionen in Folge zählen (Sterne)</strong></span>
            </label>
          </div>
        </div>
        <div class="kset-group">
          <h3 class="kset-group__title">Helden sichern und laden</h3>
          <button type="button" class="btn" data-kampf-heroes-export>Alle Helden sichern…</button>
          <button type="button" class="btn" data-kampf-heroes-import>Helden laden…</button>
        </div>
      </div>
    </div>
    <div class="kampf-settings-panel__actions">
      <p class="kampf-settings-panel__version" data-kampf-settings-version aria-label="Build-Version"></p>
      <button type="button" class="btn kampf-settings-panel__cancel" data-kampf-settings-cancel>Abbrechen</button>
      <button type="button" class="btn btn--primary kampf-settings-panel__save" data-kampf-settings-save>Speichern und schließen</button>
    </div>
  `

  backdrop.appendChild(panel)
  document.body.appendChild(backdrop)

  const tabsApi = mountSettingsTabs(panel)

  const highIniCb = panel.querySelector('[data-kampf-setting-high-ini-fa]')
  const concealCb = panel.querySelector(
    '[data-kampf-setting-conceal-announcements]'
  )
  const stampsCb = panel.querySelector('[data-kampf-setting-show-action-stamps]')
  const orientationRingsCb = panel.querySelector(
    '[data-kampf-setting-show-orientation-rings]'
  )
  const lhCounterCb = panel.querySelector('[data-kampf-setting-show-lh-counter]')
  const starChainCb = panel.querySelector('[data-kampf-setting-count-star-chain]')
  const roleHint = panel.querySelector('[data-kampf-settings-role-hint]')
  const versionEl = panel.querySelector('[data-kampf-settings-version]')
  const saveBtn = panel.querySelector('button.kampf-settings-panel__save')
  const cancelBtn = panel.querySelector('button.kampf-settings-panel__cancel')
  /**
   * Zwischenspeicher: wird beim Öffnen gefüllt und beim „Abbrechen“ verworfen.
   * „Speichern und schließen“ überträgt die Werte in die Raum-Settings.
   */
  let pendingRoom = null

  const syncUi = () => {
    const src = pendingRoom ?? getRoomSettings()
    const gm = isGmSync()
    if (highIniCb instanceof HTMLInputElement) {
      highIniCb.checked = Boolean(src.highIniFreeActions)
      highIniCb.disabled = !gm
    }
    if (concealCb instanceof HTMLInputElement) {
      concealCb.checked = Boolean(src.concealAnnouncements)
      concealCb.disabled = !gm
    }
    if (stampsCb instanceof HTMLInputElement) {
      stampsCb.checked = Boolean(src.showActionStamps)
      stampsCb.disabled = !gm
    }
    if (orientationRingsCb instanceof HTMLInputElement) {
      orientationRingsCb.checked = Boolean(src.showOrientationRings)
      orientationRingsCb.disabled = !gm
    }
    if (lhCounterCb instanceof HTMLInputElement) {
      lhCounterCb.checked = Boolean(src.showLhCounter)
      lhCounterCb.disabled = !gm
    }
    if (starChainCb instanceof HTMLInputElement) {
      starChainCb.checked = Boolean(src.countStarChain)
      starChainCb.disabled = !gm
    }
    if (roleHint) {
      roleHint.textContent =
        'Raum-Regeln gelten für alle. Speichern schließt das Fenster.'
    }
    if (versionEl) {
      versionEl.textContent = `V.${BUILD_VERSION}`
    }
    tabsApi.refresh()
  }

  const closePanel = () => {
    backdrop.hidden = true
    backdrop.setAttribute('aria-hidden', 'true')
    backdrop.style.display = 'none'
    pendingRoom = null
    gear.focus()
  }

  const openPanel = () => {
    const s = getRoomSettings()
    pendingRoom = {
      highIniFreeActions: Boolean(s.highIniFreeActions),
      concealAnnouncements: Boolean(s.concealAnnouncements),
      showActionStamps: Boolean(s.showActionStamps),
      showOrientationRings: Boolean(s.showOrientationRings),
      showLhCounter: Boolean(s.showLhCounter),
      countStarChain: Boolean(s.countStarChain),
    }
    syncUi()
    backdrop.hidden = false
    backdrop.style.display = 'flex'
    backdrop.setAttribute('aria-hidden', 'false')
    saveBtn instanceof HTMLElement ? saveBtn.focus() : null
  }

  const saveAndClose = async () => {
    if (isGmSync() && pendingRoom) {
      const target = pendingRoom
      await patchRoomSettings((cur) => ({ ...cur, ...target }))
    }
    closePanel()
  }

  gear.addEventListener('click', (e) => {
    e.preventDefault()
    openPanel()
  })

  saveBtn?.addEventListener('click', (e) => {
    e.preventDefault()
    e.stopPropagation()
    void saveAndClose()
  })

  cancelBtn?.addEventListener('click', (e) => {
    e.preventDefault()
    e.stopPropagation()
    closePanel()
  })

  for (const mode of ['export', 'import']) {
    panel
      .querySelector(`[data-kampf-heroes-${mode}]`)
      ?.addEventListener('click', async (e) => {
        e.preventDefault()
        if (!isGmSync()) return
        closePanel()
        const transfer = await import('./heroTransfer.js')
        if (mode === 'import') return transfer.importHeroes()
        transfer.exportHeroes(
          await OBR.scene.items.getItems((item) => item.layer === 'CHARACTER')
        )
      })
  }

  /** true nur wenn die Druckgeste direkt den Dimm traf (kein Markieren aus einem Feld, Loslassen auf Dimm). */
  let backdropPointerFromBackdrop = false
  backdrop.addEventListener('pointerdown', (e) => {
    backdropPointerFromBackdrop = e.target === backdrop
  })
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop && backdropPointerFromBackdrop) closePanel()
  })

  const onDocKey = (e) => {
    if (e.key === 'Escape' && !backdrop.hidden) {
      e.preventDefault()
      closePanel()
    }
  }
  document.addEventListener('keydown', onDocKey)

  highIniCb?.addEventListener('change', () => {
    if (!isGmSync() || !(highIniCb instanceof HTMLInputElement)) return
    if (pendingRoom) pendingRoom.highIniFreeActions = highIniCb.checked
  })

  concealCb?.addEventListener('change', () => {
    if (!isGmSync() || !(concealCb instanceof HTMLInputElement)) return
    if (pendingRoom) pendingRoom.concealAnnouncements = concealCb.checked
  })

  stampsCb?.addEventListener('change', () => {
    if (!isGmSync() || !(stampsCb instanceof HTMLInputElement)) return
    if (pendingRoom) pendingRoom.showActionStamps = stampsCb.checked
  })

  orientationRingsCb?.addEventListener('change', () => {
    if (!isGmSync() || !(orientationRingsCb instanceof HTMLInputElement)) return
    if (pendingRoom) pendingRoom.showOrientationRings = orientationRingsCb.checked
  })

  lhCounterCb?.addEventListener('change', () => {
    if (!isGmSync() || !(lhCounterCb instanceof HTMLInputElement)) return
    if (pendingRoom) pendingRoom.showLhCounter = lhCounterCb.checked
  })

  starChainCb?.addEventListener('change', () => {
    if (!isGmSync() || !(starChainCb instanceof HTMLInputElement)) return
    if (pendingRoom) pendingRoom.countStarChain = starChainCb.checked
  })

  const offSettings = onRoomSettingsChange(() => {
    if (!backdrop.hidden) syncUi()
  })

  const offPlayer = OBR.player.onChange(() => {
    if (!backdrop.hidden) syncUi()
  })

  return () => {
    document.removeEventListener('keydown', onDocKey)
    offSettings()
    offPlayer()
    tabsApi.destroy()
    gear.remove()
    backdrop.remove()
  }
}

import './style.css'
import OBR from '@owlbear-rodeo/sdk'
import { initEditAccess, isGmSync } from './editAccess.js'
import { initCombatRoom } from './combatRoom.js'
import { setupCombatControls } from './combatControls.js'
import { syncGmRoleClass } from './gmRoleClass.js'

const appRoot = document.querySelector('#app')
appRoot.innerHTML = `
  <p id="standalone-hint" class="standalone-hint" hidden></p>
  <div class="kampf-list-section" data-combat-root>
    <div class="kampf-hero-dock" id="kampf-hero-dock">
      <div class="kampf-hero-dock__bar">
        <span class="kampf-hero-dock__title"></span>
        <div class="kampf-hero-dock__nav">
        <div class="kampf-hero-dock__pill">
        <span class="kampf-hero-dock__kr" data-combat-kr hidden></span>
        <div class="kampf-head-nav">
          <button
            type="button"
            class="kampf-head-btn"
            data-combat-prev
            aria-label="Zurück: vorheriger Zug"
          >‹</button>
          <button
            type="button"
            class="kampf-head-btn kampf-head-btn--toggle"
            data-combat-toggle
            aria-label="Kampfrunde starten"
          >Starten</button>
          <button
            type="button"
            class="kampf-head-btn"
            data-combat-next
            aria-label="Weiter: Aktion eintragen oder nächster Zug"
          >›</button>
        </div>
        </div>
        <span class="kampf-settings-gear-host" id="kampf-settings-gear-host"></span>
        </div>
      </div>
    </div>
    <div class="kampf-list-head">
      <span class="kampf-h-spacer kampf-h-spacer--expand" aria-hidden="true"></span>
      <div class="kampf-col-za-group">
        <span class="kampf-col-label kampf-col-label--counter" title="Aktion">Aktion</span>
        <span class="kampf-h-spacer kampf-h-spacer--action-dist" aria-hidden="true"></span>
        <span class="kampf-col-label kampf-col-label--counter" title="Distanz (halten)">Dist</span>
        <span class="kampf-h-spacer kampf-h-spacer--action-reaction" aria-hidden="true"></span>
        <span class="kampf-col-label kampf-col-label--counter" title="Freie Aktion">Frei</span>
        <span class="kampf-h-spacer kampf-h-spacer--reaction-frei" aria-hidden="true"></span>
        <span class="kampf-col-label kampf-col-label--counter" title="Reaktion">Reakt</span>
      </div>
      <div class="kampf-head-name">
        <span class="kampf-col-label kampf-col-label--name">Name</span>
      </div>
      <span class="kampf-h-spacer" aria-hidden="true"></span>
      <span class="kampf-col-label kampf-col-label--ini">INI</span>
      <span class="kampf-h-spacer kampf-h-spacer--abw-stamps" aria-hidden="true"></span>
      <span class="kampf-h-spacer kampf-h-spacer--swap" aria-hidden="true"></span>
    </div>
    <div class="initiative-list-host" id="initiative-list-host">
      <div class="initiative-list-scroll">
        <div class="initiative-list-scroll-inner">
          <ul id="initiative-list" class="initiative-list" aria-label="kampftakt"></ul>
        </div>
        <div
          class="kampf-round-intro-board"
          data-kampf-round-intro
          hidden
          aria-modal="true"
          role="dialog"
          aria-labelledby="kampf-round-intro-title"
          aria-describedby="kampf-round-intro-hint"
        >
          <div class="kampf-round-intro-board__panel">
            <p
              class="kampf-round-intro-board__title"
              id="kampf-round-intro-title"
              data-kampf-round-intro-label
            ></p>
            <p class="kampf-round-intro-board__hint" id="kampf-round-intro-hint">
              Zum Fortfahren oben „›“ (Weiter) drücken.
            </p>
          </div>
        </div>
      </div>
    </div>
  </div>
`

if (OBR.isAvailable) {
  OBR.onReady(async () => {
    await initCombatRoom()
    await initEditAccess()
    syncGmRoleClass(isGmSync())
    OBR.player.onChange(() => syncGmRoleClass(isGmSync()))
    void import('./turnMarkerCleanup.js').then((m) => m.cleanupLegacyTurnMarkers())
    void import('./lhFeature.js')
    void import('./heroExFeature.js')

    const combatRoot = document.querySelector('[data-combat-root]')
    const { refreshBar } = await setupCombatControls(combatRoot)
    ;(await import('./heroActionLabel.js')).setupHeroActionLabel()

    const [{ setupContextMenu }, { setupInitiativeList }, { setupSettingsPanel }] =
      await Promise.all([
        import('./contextMenu.js'),
        import('./initiativeList.js'),
        import('./settingsPanel.js'),
      ])

    setupContextMenu()
    setupInitiativeList(document.querySelector('#initiative-list'), {
      onListChange: (items) => {
        refreshBar()
        if (items) {
          void import('./actionChrome.js').then((m) => m.syncActionChrome(items))
        }
      },
    })
    setupSettingsPanel(document.querySelector('#kampf-settings-gear-host'))
    ;(await import('./heroOrientationRingsOverlay.js')).setupHeroOrientationRings()
    ;(await import('./heroVitalBarsOverlay.js')).setupHeroVitalBars()
  })
} else {
  const hint = document.querySelector('#standalone-hint')
  hint.hidden = false
  hint.innerHTML = `
    <strong>Nur Vorschau im Browser:</strong> Ohne Owlbear Rodeo gibt es keine Szene und kein SDK –
    die Liste bleibt leer. Zum Testen die Extension in Owlbear einbinden.
    <br /><br />
    <strong>„Failed to fetch“:</strong> Owlbear nutzt HTTPS. Verwende die Manifest-URL mit
    <strong>https://</strong> (z.&nbsp;B. nach <code>npm run dev</code>:
    <code>https://localhost:5173/manifest.json</code>) und bestätige das selbstsignierte Zertifikat einmal im Browser.
    Reine <code>http://</code>-Links blockiert der Browser oft (Mixed Content).
  `
}

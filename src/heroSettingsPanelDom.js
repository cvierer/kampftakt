/**
 * Markup für das Helden-Einstellungen-Modal.
 * IDs und data-*-Attribute bleiben stabil für die Verdrahtung in initiativeList.js.
 */
import { buildPlayerHeroSettingsPageHtml } from './playerHeroSettings.js'

export function buildHeroSettingsPanelHtml() {
  return `
    <div class="kampf-settings-panel__head">
      <h2 class="kampf-settings-panel__title" id="kampf-hero-settings-title">Einstellungen</h2>
    </div>
    <div class="kampf-settings-panel__tabs" data-kset-tablist hidden></div>
    <div class="kampf-settings-panel__body" data-kset-pages>

      <div data-kset-page="held" data-kset-page-label="Held">
        <div class="kset-group">
          <h3 class="kset-group__title">Darstellung</h3>
          <label class="init-row-extra-label" data-kampf-hero-color-field-label>Heldenfarbe</label>
          <p class="kampf-settings-panel__microhint" id="kampf-hero-color-microhint">Für alle in der Szene sichtbar. Klick setzt die Farbe; „×“ entfernt sie.</p>
          <div class="kampf-hero-color-grid" data-kampf-hero-color-grid></div>
        </div>
        <div class="kset-group" data-kampf-hero-gm-only>
          <h3 class="kset-group__title">Spieler</h3>
          <div class="kset-check" title="Gilt für den Reiter Aktionen im Spieler-Fenster dieses Helden. Die Heldenfarbe bleibt immer wählbar.">
            <label class="kampf-settings-checkbox-label">
              <input type="checkbox" data-kampf-hero-player-allowed />
              <span><strong>Spieler darf seine Einstellungen ändern</strong></span>
            </label>
          </div>
        </div>
        <div class="kset-group" data-kampf-hero-gm-only>
          <h3 class="kset-group__title">Kämpfer-Vorlage</h3>
          <p class="kampf-settings-panel__microhint">Ungespeicherte Änderungen in diesem Fenster werden verworfen.</p>
          <button type="button" class="btn" data-kampf-hero-template>Vorlage laden…</button>
        </div>
        <div class="kset-group" data-kampf-hero-gm-only>
          <h3 class="kset-group__title">Sichern und Laden</h3>
          <button type="button" class="btn" data-kampf-hero-export>Held sichern…</button>
          <button type="button" class="btn" data-kampf-hero-import>Held laden…</button>
        </div>
        <div class="kset-group" data-kampf-hero-gm-only>
          <h3 class="kset-group__title">Heldenblock</h3>
          <fieldset class="kset-radios">
            <legend class="kset-radios__legend">Zusatzfeld links neben AE Zauberenergie</legend>
            <label class="kampf-settings-radio-label">
              <input type="radio" name="kampf-hero-extra-field" value="none" />
              <span><strong>Keins</strong></span>
            </label>
            <label class="kampf-settings-radio-label">
              <input type="radio" name="kampf-hero-extra-field" value="ke" />
              <span><strong>KE</strong> — Götterenergie</span>
            </label>
            <label class="kampf-settings-radio-label">
              <input type="radio" name="kampf-hero-extra-field" value="gw" />
              <span><strong>GW</strong> — Gefahrenwert</span>
            </label>
            <label class="kampf-settings-radio-label">
              <input type="radio" name="kampf-hero-extra-field" value="lo" />
              <span><strong>LO</strong> — Loyalität</span>
            </label>
          </fieldset>
          <div class="kset-check" title="Bei Vierbeinern standardmäßig ausblendbar.">
            <label class="kampf-settings-checkbox-label">
              <input type="checkbox" data-kampf-hero-show-fk />
              <span><strong>FK — Fernkampf anzeigen</strong></span>
            </label>
          </div>
          <div class="kset-check" title="Ausdauer zwischen FK und AE in der Wertezeile; standardmäßig aus.">
            <label class="kampf-settings-checkbox-label">
              <input type="checkbox" data-kampf-hero-show-au />
              <span><strong>AU — Ausdauer anzeigen</strong></span>
            </label>
          </div>
          <div class="kset-check">
            <label class="kampf-settings-checkbox-label">
              <input type="checkbox" data-kampf-hero-show-ae />
              <span><strong>AE — Zauberenergie anzeigen</strong></span>
            </label>
          </div>
        </div>
      </div>

      ${buildPlayerHeroSettingsPageHtml()}

      <div data-kset-page="aktionen" data-kset-page-label="Aktionen" data-kampf-hero-gm-only>
        <div class="kset-group">
          <h3 class="kset-group__title">Ladungen / KR</h3>
          <p class="kampf-settings-panel__microhint" title="Aktions-Ladungen + Reaktions-Schilde + gestempelte Ladungen = Ladungen gesamt (konstant). Beim Rundenstart werden Objekte und Schilde daraus befüllt. Bei INI &lt; 0 wird intern eine Aktionsladung zugunsten der Reaktion verschoben.">Aktion + Reaktion + Stempel = Gesamtladung. Bei INI &lt; 0 wandert 1 Ladung zur Reaktion.</p>
          <div class="kset-field">
            <label class="kset-field__label" for="kampf-hero-settings-pool-max">Ladungen gesamt</label>
            <input type="text" id="kampf-hero-settings-pool-max" class="init-row-extra-input" inputmode="numeric" autocomplete="off" spellcheck="false" title="Gesamtbudget Angriff+Abwehr pro KR (1–20)" />
          </div>
          <div class="kset-field">
            <label class="kset-field__label" for="kampf-hero-settings-pool-ang">Aktionsladungen</label>
            <input type="text" id="kampf-hero-settings-pool-ang" class="init-row-extra-input" inputmode="numeric" autocomplete="off" spellcheck="false" title="Ladungen als Aktionsobjekte beim Rundenstart (0…Max); Reaktion = Rest" />
          </div>
          <div class="kset-field">
            <label class="kset-field__label" for="kampf-hero-settings-pool-abw">Reaktionsladungen</label>
            <input type="text" id="kampf-hero-settings-pool-abw" class="init-row-extra-input" inputmode="numeric" autocomplete="off" spellcheck="false" title="Ladungen als blaue Schilde beim Rundenstart (0…Max); Aktion = Rest" />
          </div>
        </div>
        <div class="kset-group">
          <h3 class="kset-group__title">Zusatzaktionen</h3>
          <div class="kset-field">
            <label class="kset-field__label" for="kampf-hero-settings-fa-max">Freie Aktionen (max.)</label>
            <input type="text" id="kampf-hero-settings-fa-max" class="init-row-extra-input" inputmode="numeric" autocomplete="off" spellcheck="false" title="0–10; leer = Raum-Regel (2 F.A., bei hoher Initiative bis 4)" />
          </div>
          <div class="kset-field">
            <label class="kset-field__label" for="kampf-hero-settings-ang-count">Zusätzliche Angriffe</label>
            <input type="text" id="kampf-hero-settings-ang-count" class="init-row-extra-input" inputmode="numeric" autocomplete="off" spellcheck="false" title="0–10 zusätzliche Angriffs-ZAOs" />
          </div>
          <div class="kset-field">
            <label class="kset-field__label" for="kampf-hero-settings-par-count">Zusätzliche Paraden</label>
            <input type="text" id="kampf-hero-settings-par-count" class="init-row-extra-input" inputmode="numeric" autocomplete="off" spellcheck="false" title="0–10 zusätzliche schwarze Schilde" />
          </div>
          <fieldset class="kampf-settings-convert-announce" data-kampf-hero-abw-split>
            <legend class="kampf-settings-convert-announce__legend">Parade aufspalten</legend>
            <label class="kampf-settings-radio-label">
              <input type="radio" name="kampf-hero-abw-split" value="0" />
              <span><strong>Aus</strong></span>
            </label>
            <label class="kampf-settings-radio-label">
              <input type="radio" name="kampf-hero-abw-split" value="2" />
              <span><strong>/2 (zwei Teilparaden)</strong></span>
            </label>
            <label class="kampf-settings-radio-label">
              <input type="radio" name="kampf-hero-abw-split" value="3" />
              <span><strong>/3 (drei Teilparaden)</strong></span>
            </label>
          </fieldset>
          <p class="kampf-settings-panel__microhint" data-abw-split-hint hidden></p>
        </div>
        <div class="kset-group">
          <h3 class="kset-group__title">Erschwernis</h3>
          <div class="kset-check" title="ggf. nicht möglich bei Schildkampf oder bestimmten Waffengattungen">
            <label class="kampf-settings-checkbox-label">
              <input type="checkbox" data-kampf-hero-paat-allowed />
              <span><strong>PA→AT: Parade in Attacke umwandeln erlauben</strong></span>
            </label>
          </div>
          <div class="kset-field">
            <label class="kset-field__label" for="kampf-hero-settings-at-pen-paat">AT-Erschwernis bei Umwandlung</label>
            <input type="text" id="kampf-hero-settings-at-pen-paat" class="init-row-extra-input" inputmode="numeric" autocomplete="off" spellcheck="false" maxlength="1" title="0–9; wird am AT-Wert addiert, solange die Navigation auf dieser Aktion steht (Standard 4)." />
          </div>
          <div class="kset-field">
            <label class="kset-field__label" for="kampf-hero-settings-at-pen-zat">Erschwernis für zusätzliche Attacke</label>
            <input type="text" id="kampf-hero-settings-at-pen-zat" class="init-row-extra-input" inputmode="numeric" autocomplete="off" spellcheck="false" maxlength="1" title="0–9; wird am AT-Wert addiert, solange die Navigation auf dieser Aktion steht (Standard 9)." />
          </div>
          <div class="kset-field">
            <label class="kset-field__label" for="kampf-hero-settings-pa-pen-atpa">PA-Erschwernis bei Umwandlung</label>
            <input type="text" id="kampf-hero-settings-pa-pen-atpa" class="init-row-extra-input" inputmode="numeric" autocomplete="off" spellcheck="false" maxlength="1" title="AT→PA, 0–9: Erschwernis auf dem Schild, das beim Leeren der Mutter-Aktion entsteht (Standard 4). Bei 0 keine Markierung." />
          </div>
        </div>
        <div class="kset-group">
          <h3 class="kset-group__title">INI &lt; 0</h3>
          <p class="kampf-settings-panel__microhint">Wie viele Ladungen gesperrt werden und ob das Schwert verfügbar bleibt.</p>
          <div class="kset-field">
            <label class="kset-field__label" for="kampf-hero-settings-ini-neg-lost">Weniger Aktionen</label>
            <input type="text" id="kampf-hero-settings-ini-neg-lost" class="init-row-extra-input" inputmode="numeric" autocomplete="off" spellcheck="false" title="Wie viele Ladungen im negativen INI-Bereich gesperrt werden (0–10). Standard: 1." />
          </div>
          <div class="kset-field">
            <label class="kset-field__label" for="kampf-hero-settings-ini-neg-ang">Angriffe erlaubt</label>
            <select id="kampf-hero-settings-ini-neg-ang" class="init-row-extra-input init-row-extra-select">
              <option value="no">Nein (kein Schwert)</option>
              <option value="yes">Ja (Schwert erlaubt)</option>
              <option value="zatOnly">Nur z.AT zulassen</option>
            </select>
          </div>
        </div>
        <div class="kset-group">
          <h3 class="kset-group__title">Umwandlung</h3>
          <p class="kampf-settings-panel__microhint" title="Greifen nur, wenn das Schloss in der Liste auf Automatik steht und die Navigation nicht am Beginn/Ende der Kampfrunde ist. Nur eine der Regeln oder keine.">Nur bei Schloss „Automatik“, außerhalb KR-Beginn/-Ende.</p>
          <fieldset class="kampf-settings-convert-announce" data-kampf-hero-convert-announce>
            <legend class="kampf-settings-convert-announce__legend">Ansage-Regel</legend>
            <label class="kampf-settings-radio-label">
              <input type="radio" name="kampf-hero-convert-announce" value="none" />
              <span><strong>Nur bei Beginn und Ende der Kampfrunde</strong></span>
            </label>
            <label class="kampf-settings-radio-label" title="Solange die globale Kampf-Navigation noch nicht den Mutter-Zug dieses Helden verlassen hat (einschließlich seiner 2.-Aktionszeilen mit gleicher INI), darf der Spieler die Umwandlungs-Pfeile nutzen.">
              <input type="radio" name="kampf-hero-convert-announce" value="firstPhase" />
              <span><strong>Bis einschl. erster INI-Phase</strong></span>
            </label>
            <label class="kampf-settings-radio-label" title="Der Spieler darf die Umwandlungs-Pfeile in jeder Navigations-Position der Kampfrunde nutzen; inkl. Spiegelanzeige an regulären 2.-Aktionszeilen.">
              <input type="radio" name="kampf-hero-convert-announce" value="entireRound" />
              <span><strong>Gesamte Kampfrunde</strong></span>
            </label>
          </fieldset>
        </div>
        <div class="kset-group">
          <h3 class="kset-group__title">Phasen-Offsets</h3>
          <div class="kset-field">
            <label class="kset-field__label" for="kampf-hero-settings-offset">Offset L.H.</label>
            <input type="text" id="kampf-hero-settings-offset" class="init-row-extra-input" inputmode="numeric" autocomplete="off" spellcheck="false" title="Abstand der L.H.-Auslöser-INI unter der Helden-INI (Standard 8)" />
          </div>
          <div class="kset-field">
            <label class="kset-field__label" for="kampf-hero-settings-zat-offset">Offset z.AT</label>
            <input type="text" id="kampf-hero-settings-zat-offset" class="init-row-extra-input" inputmode="numeric" autocomplete="off" spellcheck="false" title="Abstand zusätzlicher Angriffe unter der Helden-INI (Standard 4)" />
          </div>
          <div class="kset-field">
            <label class="kset-field__label" for="kampf-hero-settings-ao-offset">Offset 2.AO / PA→AT</label>
            <input type="text" id="kampf-hero-settings-ao-offset" class="init-row-extra-input" inputmode="numeric" autocomplete="off" spellcheck="false" title="Abstand der 2.A.-Wurzel bei Plus/Umwandlung unter der Helden-INI (Standard 8)" />
          </div>
          <div class="kset-field">
            <label class="kset-field__label" for="kampf-hero-settings-apkr">L.H. Aktionen / KR</label>
            <input type="text" id="kampf-hero-settings-apkr" class="init-row-extra-input" inputmode="numeric" autocomplete="off" spellcheck="false" title="Längerfristige Handlung: Auslöser pro Kampfrunde (1–10)" />
          </div>
        </div>
      </div>

      <div data-kset-page="wunden" data-kset-page-label="Wunden &amp; Zonen" data-kampf-hero-gm-only data-kampf-hero-wappen-section>
        <div class="kset-group">
          <h3 class="kset-group__title">Trefferzonen</h3>
          <p class="kampf-settings-panel__microhint">Hier legst du fest, welche Trefferzonen dieser Kämpfer hat. Wunden und Rüstung trägst du im Heldenblock ein.</p>
          <fieldset class="kampf-zone-shapes">
            <legend class="kset-radios__legend">Körperform</legend>
            <label class="kampf-zone-shape">
              <input type="radio" name="kampf-hero-wappen-source" value="global" />
              <span>Mensch</span>
            </label>
            <label class="kampf-zone-shape">
              <input type="radio" name="kampf-hero-wappen-source" value="vierbeiner" />
              <span>Vierbeiner</span>
            </label>
            <label class="kampf-zone-shape">
              <input type="radio" name="kampf-hero-wappen-source" value="own" />
              <span>Eigene</span>
            </label>
          </fieldset>
          <div data-kampf-hero-wappen-host></div>
          <div data-kampf-hero-slot9-host hidden></div>
          <button type="button" class="btn kampf-zone-action" data-kampf-hero-slot9-add title="9. Trefferzone (Feld SW im Heldenblock), z. B. ein Schwanz.">+ Zusatzzone</button>
        </div>
      </div>

      <div data-kset-page="zustand" data-kset-page-label="LE &amp; Tod" data-kampf-hero-gm-only>
        <div class="kset-group">
          <h3 class="kset-group__title">LE &amp; Zustand</h3>
          <div class="kset-check" title="Kampfunfähig, sobald die LE die Schwelle „unfähig“ erreicht.">
            <label class="kampf-settings-checkbox-label">
              <input type="checkbox" data-kampf-hero-unfaehig-enabled />
              <span><strong>Auto-Mod „unfähig“</strong></span>
            </label>
          </div>
          <div class="kset-field">
            <label class="kset-field__label" for="kampf-hero-unfaehig-threshold-value">Schwelle „unfähig“</label>
            <input type="text" id="kampf-hero-unfaehig-threshold-value" class="init-row-extra-input" inputmode="numeric" autocomplete="off" spellcheck="false" title="0 oder größer. Standard Mensch: 5, Vierbeiner: 0." />
          </div>
          <fieldset class="kampf-settings-convert-announce">
            <legend class="kampf-settings-convert-announce__legend">Todesregel</legend>
            <label class="kampf-settings-radio-label">
              <input type="radio" name="kampf-hero-death-mode" value="lt0" />
              <span><strong>Tod bei LE ≤ 0</strong></span>
            </label>
            <label class="kampf-settings-radio-label">
              <input type="radio" name="kampf-hero-death-mode" value="minusKo" />
              <span><strong>Tod bei LE unter −KO</strong></span>
            </label>
            <label class="kampf-settings-radio-label">
              <input type="radio" name="kampf-hero-death-mode" value="minusOnePointFiveKo" />
              <span><strong>Tod bei LE unter −1,5 KO</strong></span>
            </label>
          </fieldset>
        </div>
        <div class="kset-group">
          <h3 class="kset-group__title">„Unfähig“-Details</h3>
          <div class="kset-field" style="grid-template-columns: 1fr;">
            <label class="kset-field__label" for="kampf-hero-unfaehig-mark-fields">Markierung (rote Diagonale)</label>
            <input type="text" id="kampf-hero-unfaehig-mark-fields" class="init-row-extra-input" autocomplete="off" spellcheck="false" title="Kommagetrennt, z. B. at,pa,a,tp,fk" />
          </div>
          <div class="kset-field" style="grid-template-columns: 1fr;">
            <label class="kset-field__label" for="kampf-hero-unfaehig-fixed-fields">Optische Fixwerte</label>
            <input type="text" id="kampf-hero-unfaehig-fixed-fields" class="init-row-extra-input" autocomplete="off" spellcheck="false" title="Kommagetrennt, z. B. at=0,pa=0,a=0,tp=0,fk=0,gs=1" />
          </div>
        </div>
      </div>

      <div data-kset-page="karte" data-kset-page-label="Distanzen" data-kampf-hero-gm-only>
        <div data-kampf-hero-dist></div>
      </div>

    </div>
    <p class="kampf-zone-problem" data-kampf-hero-save-problem role="alert" hidden></p>
    <div class="kampf-settings-panel__actions">
      <button type="button" class="btn kampf-settings-panel__cancel" data-kampf-hero-settings-cancel>Abbrechen</button>
      <button type="button" class="btn btn--primary kampf-settings-panel__save" data-kampf-hero-settings-save>Speichern und schließen</button>
    </div>
  `
}

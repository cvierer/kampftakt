// Statische Tooltip-/Regeltexte für den Heldenblock (Mouseover).
// Aus iniModMeta.js ausgelagert und dort über das Barrel re-exportiert.

/** Tooltip WS-Feld (Mouseover). */
export const WS_RULES_TOOLTIP =
  'Grundwert der WS: halbe KO. Ein Treffer mit mehr SP als WS schlägt eine Wunde, mehr als KO zwei, mehr als 1,5 × KO drei.'

/** Tooltip LE-Schwellen-Anzeige (Mouseover auf „S“). */
export const LE_THRESHOLD_TOOLTIP =
  'Abzüge bei wenig LE (Eigenschaften, AT, PA, FK / Talente und Zauber): unter 1/2 LE 1/3, unter 1/3 LE 2/6, unter 1/4 LE 3/9. Von 5 bis 0 LE kampfunfähig. Ab 0 LE droht der Tod nach 1W6 × KO Kampfrunden.'

/** Regeltexte für die drei Wundmarken pro Trefferzone (Mouseover). */
export const WUNDEN_DOTS_TOOLTIP_BY_ZONE = {
  kopf:
    'Kopf (W20: 19 bis 20). Je Wunde: KL, IN, MU, IB –2, INI –2W6. 3. Wunde: +2W6 SP, bewusstlos, Blutung.',
  brust:
    'Brust (W20: 15 bis 18). Je Wunde: AT, PA, KK, KO, AW –1, +1W6 SP. 3. Wunde: bewusstlos, Blutung.',
  ruecken:
    'Rücken (W20: 15 bis 18). Je Wunde: AT, PA, KK, KO, AW –1, +1W6 SP. 3. Wunde: bewusstlos, Blutung.',
  schildarm:
    'Arme (W20: 9, 11, 13 = Schildarm; 10, 12, 14 = Schwertarm). Je Wunde: AT, PA, FF, KK –2 (dieser Arm). 3. Wunde: Arm unbrauchbar.',
  schwertarm:
    'Arme (W20: 9, 11, 13 = Schildarm; 10, 12, 14 = Schwertarm). Je Wunde: AT, PA, FF, KK –2 (dieser Arm). 3. Wunde: Arm unbrauchbar.',
  bauch:
    'Bauch (W20: 7 bis 8). Je Wunde: AT, PA, GS, KK, KO, IB, AW –1, +1W6 SP. 3. Wunde: bewusstlos, Blutung.',
  lbein:
    'Beine (W20: 1, 3, 5 = Bein links; 2, 4, 6 = Bein rechts). Je Wunde: AT, PA, AW, GE, IB –2, GS –1. 3. Wunde: Sturz, kampfunfähig.',
  rbein:
    'Beine (W20: 1, 3, 5 = Bein links; 2, 4, 6 = Bein rechts). Je Wunde: AT, PA, AW, GE, IB –2, GS –1. 3. Wunde: Sturz, kampfunfähig.',
}

/**
 * Ladbare Mod-Vorlagen: wenige häufige Lagen, immer aus Sicht des Kämpfers,
 * der die Mod bekommt. Minus verschlechtert, `=0` ist ein Fixwert, fehlende
 * Felder bleiben unverändert.
 */

/**
 * @typedef {{ field: string, delta?: number, absolute?: boolean }} ModTemplateRow
 * @typedef {{ group: string, title: string, name: string, rows: ModTemplateRow[], hint: string }} ModTemplate
 */

const add = (field, delta) => ({ field, delta })
const fix = (field) => ({ field, delta: 0, absolute: true })

/** AT, PA, AW, FK, IB: Zahl = Änderung (0 = keine), `'=0'` = Fixwert. */
function values(at, pa, aw, fk = 0, ib = 0) {
  return [['at', at], ['pa', pa], ['a', aw], ['fk', fk], ['ib', ib]]
    .filter(([, value]) => value !== 0)
    .map(([field, value]) => (value === '=0' ? fix(field) : add(field, value)))
}

/** `name` wird Mod-Name (max. 20 Zeichen). */
function tpl(group, title, rows, hint = '', name = title) {
  return { group, title, name, rows, hint }
}

/** @type {ModTemplate[]} */
export const MOD_TEMPLATES = [
  tpl('Sicht', 'Dämmerung', values(-1, -2, -2, -2)),
  tpl('Sicht', 'Mondlicht', values(-3, -3, -3, -4)),

  tpl('Haltung', 'Kniend', values(-1, -1, -4), 'Gegner: AT +1, PA +3.'),
  tpl('Haltung', 'Liegend', values(-3, -3, '=0'), 'Gegner: AT +3, PA +5.'),

  tpl('Umgebung', 'Knietiefes Wasser', values(0, -2, -2)),
  tpl('Umgebung', 'Schlamm / Tiefschnee', values(-2, -2, -4),
    'GS halbieren. Schnelle Manöver: Körperbeherrschung.'),
  tpl('Umgebung', 'Starker Wind', values(-1, -1, 0, -4), 'Bögen teils unbrauchbar.'),
  tpl('Umgebung', 'Rauch / Nebel', values(-2, -2, -2, -4),
    'Jede Minute KO-Probe, sonst AuP −1.'),

  tpl('Enge', 'Enge: Schwungwaffe', values(-6, -2, 0)),
  tpl('Enge', 'Enge: kurze Waffe', values(-2, 0, 0)),
  tpl('Enge', 'Enge: Stangenwaffe', values(0, -2, 0)),

  tpl('Lage', 'Gegen 2 Gegner', values(0, -1, -1)),
  tpl('Lage', 'In Überzahl', values(1, 0, 0)),
  tpl('Lage', 'Von hinten angegriffen', values(0, '=0', '=0'), 'Angreifer: AT +5.', 'Von hinten'),

  tpl('Zustand', 'Benommen / Erschöpft', values(-2, -2, -2, -2, -2),
    'Nach Treffern, Wunden oder Patzern.'),

  tpl('Sonstiges', 'Wehrlos', values('=0', '=0', '=0', '=0'), 'Angreifer: AT +8.'),
]

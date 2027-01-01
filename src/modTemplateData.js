/**
 * Ladbare Mod-Vorlagen für häufige Kampfsituationen, eigene Richtwerte.
 * Minus verschlechtert, `=0` ist ein Fixwert, leer trägt man selbst ein.
 * PA-Werte gelten auch fürs Ausweichen (AW, Feld `a`).
 */

/**
 * @typedef {{ field: string, delta?: number, absolute?: boolean }} ModTemplateRow
 * @typedef {{ group: string, title: string, name: string, rows: ModTemplateRow[], hint: string }} ModTemplate
 */

/** AT und PA (samt AW); 0 lässt den Wert weg. */
function fight(at, pa) {
  const rows = []
  if (at) rows.push({ field: 'at', delta: at })
  if (pa) rows.push({ field: 'pa', delta: pa }, { field: 'a', delta: pa })
  return rows
}

const add = (field, delta) => ({ field, delta })
const fix = (field) => ({ field, delta: 0, absolute: true })
const open = (...fields) => fields.map((field) => ({ field }))

/** `name` wird Mod-Name (max. 20 Zeichen). */
function tpl(group, name, rows, hint = '') {
  return { group, title: name, name, rows, hint }
}

/** @type {ModTemplate[]} */
export const MOD_TEMPLATES = [
  tpl('Sicht', 'Dämmerung', [...fight(-2, -2), add('fk', -3)]),
  tpl('Sicht', 'Dunkelheit', [...fight(-4, -4), add('fk', -6)]),
  tpl('Sicht', 'Finsternis', [...fight(-7, -7), add('fk', -10)]),
  tpl('Sicht', 'Unsichtbares Ziel', [...fight(-7, -7), add('fk', -10)]),

  tpl('Haltung', 'Liegend', fight(-4, -4)),
  tpl('Haltung', 'Kniend', fight(-2, -2)),
  tpl('Haltung', 'Erhöhte Position', fight(2, 1)),
  tpl('Haltung', 'Gegen Liegende', [add('at', 3)]),

  tpl('Umgebung', 'Enge', fight(-3, -1)),
  tpl('Umgebung', 'Rutschiger Boden', fight(-2, -2)),
  tpl('Umgebung', 'Knietiefes Wasser', fight(-1, -2)),
  tpl('Umgebung', 'Unter Wasser', [...fight(-5, -5), add('fk', -8)]),

  tpl('Lage', 'Unterzahl', fight(0, -2)),
  tpl('Lage', 'Überzahl', [add('at', 1)]),
  tpl('Lage', 'Von hinten', [add('at', 4)]),
  tpl('Lage', 'Überrascht', [fix('pa'), fix('a')], 'Keine Abwehr möglich.'),

  tpl('Zustand', 'Erschöpft', [...fight(-2, -2), add('ib', -2)]),
  tpl('Zustand', 'Verängstigt', [...fight(-2, -2), add('mu', -2)]),
  tpl('Zustand', 'Betäubt', [...fight(-3, -3), add('ib', -3)]),
  tpl('Zustand', 'Vergiftet', open('at', 'pa', 'a', 'ge', 'kk'),
    'Werte je nach Gift selbst eintragen.'),
  tpl('Zustand', 'Wehrlos', [fix('at'), fix('pa'), fix('a')]),

  tpl('Sonstiges', 'Falsche Hand', fight(-5, -5)),
  tpl('Sonstiges', 'Behelfswaffe', fight(-2, -3)),
  tpl('Sonstiges', 'Bewegtes Ziel', [add('fk', -3)]),
]

/**
 * Kämpfer-Vorlagen: Werte aufbauen und Trefferzonen je Körperform bauen.
 */
import { TEMPLATE_ROWS } from './heroTemplateData.js'
import { TEMPLATE_VALUE_FIELDS } from './heroTemplateFields.js'
import { TEMPLATE_SEARCH_TERMS } from './heroTemplateSearchTerms.js'
import {
  cloneDefaultWappenDefs,
  cloneVierbeinerWappenDefs,
} from './wappenDefs.js'

const BEAST_BODIES = new Set(['vierbeiner', 'ohneSchwanz', 'schlange', 'skorpion', 'vogel'])

const ATTRIBUTES = ['MU', 'KL', 'IN', 'CH', 'FF', 'GE', 'KO', 'KK']
/** Tiere haben wenig Verstand, Ausstrahlung und Fingerfertigkeit. */
const BEAST_ATTRIBUTES = { KL: 4, CH: 5, FF: 3 }
const ZONES = ['kopf', 'brust', 'ruecken', 'schildarm', 'schwertarm', 'bauch', 'lbein', 'rbein']
/** Bei Menschenzonen ist die Rüstung an Rumpf und Bauch am stärksten. */
const TORSO = new Set(['brust', 'ruecken', 'bauch'])

/** Eine Datenzeile aus `TEMPLATE_ROWS` → Vorlage. */
function buildTemplate(line) {
  const [name, body, level, focus, le, combat, tp, armor, extras] = line.split('|')
  const beast = BEAST_BODIES.has(body)
  const extra = Object.fromEntries(
    extras.split(' ').filter(Boolean).map((pair) => pair.split('='))
  )
  const attributes = Object.fromEntries(
    ATTRIBUTES.map((a) => [a, (beast && BEAST_ATTRIBUTES[a]) || 9 + Number(level)])
  )
  for (const a of focus.split(',')) attributes[a] += 2

  const [at, pa] = combat.split(',').map(Number)
  const rsValue = Number(armor)
  const be = beast ? 0 : Math.floor(rsValue / 2)
  const columns = {
    ...attributes,
    LE: le,
    AE: extra.ae ?? 0,
    MR: extra.mr ?? Number(level) + 2,
    WS: Math.ceil(attributes.KO / 2),
    IB: 8 + Number(level),
    GS: extra.gs ?? 8,
    BE: be,
    AT: at,
    PA: pa,
    AW: Math.max(1, pa - 2 - be),
    TP: tp,
  }
  /** @type {Record<string, string>} */
  const values = {}
  for (const field of TEMPLATE_VALUE_FIELDS) {
    values[field.id] = field.column ? String(columns[field.column]) : ''
  }
  values.fk = extra.fk ?? ''

  const rs = Object.fromEntries(
    ZONES.map((zone) => [
      zone,
      String(beast || TORSO.has(zone) ? rsValue : Math.max(0, rsValue - 1)),
    ])
  )
  const template = { name, body, beast, values, rs }
  for (const key of ['ke', 'gw', 'lo']) if (extra[key]) template[key] = extra[key]
  return template
}

export const HERO_TEMPLATES = Object.freeze(
  TEMPLATE_ROWS.trim().split('\n').map(buildTemplate)
)

/**
 * Trefferzonen-Aufbau einer Körperform.
 * `template: 'vierbeiner'` / `override` werden so ins Token-Meta geschrieben;
 * beides `null` = Menschen-Zonen (Raum-Vorgabe).
 *
 * @param {string} body
 */
export function templateZoneSetup(body) {
  if (body === 'vierbeiner') return { template: 'vierbeiner', override: null }
  if (body === 'mensch') return { template: null, override: null }
  if (body === 'echse') {
    // Beschwänzte Wesen 1–2 Schwanz, 3–6 Beine; Wirkung wie Bauch.
    const defs = cloneDefaultWappenDefs()
    for (const d of defs) {
      if (d.id !== 'lbein' && d.id !== 'rbein') continue
      d.w20Range.from = 3
      d.woundTooltip = d.woundTooltip.replace(
        /W20: [^)]*/,
        'W20: 3, 5 = Bein links; 4, 6 = Bein rechts'
      )
    }
    const bauch = defs.find((d) => d.id === 'bauch')
    defs.push({
      id: 'schwanz',
      active: true,
      slot: 9,
      abbr: 'SW',
      label: 'Schwanz',
      tooltip: 'Schwanz, Trefferzone',
      woundTooltip: 'Schwanz (W20: 1 bis 2): Wirkung wie eine Bauchwunde.',
      w20Range: { from: 1, to: 2, parity: 'all', frontalSplit: null },
      autoMods: bauch.autoMods.map((m) => ({ ...m })),
    })
    return { template: null, override: defs }
  }

  const byId = new Map(cloneVierbeinerWappenDefs().map((d) => [d.id, d]))
  /** Zone mit neuer W20-Spanne; Tooltip nennt dieselbe Spanne. */
  const zone = (id, from, to, patch = {}) => {
    const d = { ...byId.get(id), ...patch }
    d.w20Range = { from, to, parity: 'all', frontalSplit: null }
    d.woundTooltip = d.woundTooltip.replace(/W20: [^)]*/, `W20: ${from} bis ${to}`)
    return d
  }
  if (body === 'ohneSchwanz') {
    return {
      template: null,
      override: [zone('kopf', 17, 20), zone('rumpf', 1, 8), zone('beine', 9, 16)],
    }
  }
  if (body === 'schlange') {
    return {
      template: null,
      override: [zone('kopf', 17, 20), zone('rumpf', 1, 10), zone('schwanz', 11, 16)],
    }
  }
  if (body === 'vogel') {
    const fluegel = {
      abbr: 'FL',
      label: 'Flügel',
      tooltip: 'Flügel, Trefferzone',
      woundTooltip: 'Flügel (W20: 9 bis 16): pro Wunde AT, PA, GE –2; GS –2.',
    }
    return {
      template: null,
      override: [zone('kopf', 17, 20), zone('rumpf', 1, 8), zone('beine', 9, 16, fluegel)],
    }
  }
  if (body === 'skorpion') {
    const stachel = {
      abbr: 'ST',
      label: 'Stachel',
      tooltip: 'Stachel, Trefferzone',
      woundTooltip: 'Stachel (W20: 20): keine automatischen Mods; Effekte rein narrativ.',
    }
    return {
      template: null,
      override: [
        zone('kopf', 17, 19),
        zone('rumpf', 1, 8),
        zone('beine', 9, 16),
        zone('schwanz', 20, 20, stachel),
      ],
    }
  }
  throw new Error(`Unbekannte Körperform: ${body}`)
}

/**
 * RS je Zonen-ID passend zur Körperform.
 *
 * @param {{ body: string, rs: Record<string, string> }} template
 * @returns {Record<string, string>}
 */
export function templateArmor(template) {
  const { body, rs } = template
  if (body === 'mensch') return { ...rs }
  if (body === 'echse') return { ...rs, schwanz: rs.bauch }
  const out = { kopf: rs.kopf, rumpf: rs.brust, beine: rs.lbein, schwanz: rs.brust }
  if (body === 'ohneSchwanz' || body === 'vogel') delete out.schwanz
  if (body === 'schlange') delete out.beine
  return out
}

/** Vergleichsform für Suche und Namensvorschlag. */
export function normalizeTemplateSearch(text) {
  return String(text ?? '')
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z]/g, '')
}

/** Vorlagenname → zugeordnete Suchbegriffe. */
const TERMS_BY_NAME = new Map()
for (const [term, names] of Object.entries(TEMPLATE_SEARCH_TERMS)) {
  for (const name of names.split(' ')) {
    TERMS_BY_NAME.set(name, [...(TERMS_BY_NAME.get(name) ?? []), term])
  }
}

/**
 * Treffergüte, kleiner ist besser: ganzes Wort oder Suchbegriff, Wortanfang,
 * Wortende (z. B. „Packesel“), mitten im Wort. `null` = kein Treffer.
 */
function searchRank(name, q) {
  if (q === '') return 0
  const words = [
    ...name.split('_').map(normalizeTemplateSearch),
    ...(TERMS_BY_NAME.get(name) ?? []),
  ]
  if (words.includes(q)) return 0
  if (words.some((w) => w.startsWith(q))) return 1
  if (words.some((w) => w.endsWith(q))) return 2
  return normalizeTemplateSearch(name).includes(q) ? 3 : null
}

/**
 * Gefilterte Vorlagen: beste Treffer zuerst, bei Gleichstand passend zum Token-Namen.
 *
 * @param {string} query
 * @param {string} [tokenName]
 */
export function searchTemplates(query, tokenName = '') {
  const q = normalizeTemplateSearch(query)
  const token = normalizeTemplateSearch(tokenName)
  const matchesToken = (t) =>
    token.length >= 3 &&
    t.name.split('_').some((part) => {
      const p = normalizeTemplateSearch(part)
      return p.length >= 3 && (token.includes(p) || p.includes(token))
    })
  return HERO_TEMPLATES.map((t) => ({ t, rank: searchRank(t.name, q) }))
    .filter((hit) => hit.rank !== null)
    .sort((a, b) => a.rank - b.rank || matchesToken(b.t) - matchesToken(a.t))
    .map((hit) => hit.t)
}

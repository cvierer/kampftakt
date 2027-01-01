/**
 * Welche Token-Felder zu einem Helden gehören, wie sie geprüft werden und wie
 * sie zurückgeschrieben werden. Ohne Oberfläche.
 */
import * as K from './heroExMetaKeys.js'
import { HERO_EX_MODS, MOD_FIELDS } from './heroExMods.js'
import { TEMPLATE_VALUE_FIELDS } from './heroTemplateFields.js'
import { normalizeSlot9Def, normalizeWappenDefs } from './wappenDefs.js'

const ZONE_KEY = /^hz[A-Z][A-Za-z0-9_-]{0,30}?(Rs|W)$/

/** Werte und Trefferzonen: das, was auch eine Vorlage ausmacht. */
const VALUE_KEYS = [
  ...TEMPLATE_VALUE_FIELDS.flatMap((f) => (f.keys.length > 1 ? [f.keys[1]] : f.keys)),
  K.HERO_EX_KE_MAX, K.HERO_EX_EXTRA_FIELD, K.HERO_EX_GW, K.HERO_EX_LO,
  K.HERO_EX_SHOW_FK, K.HERO_EX_SHOW_AE, K.HERO_DEATH_MODE,
  K.HERO_DEATH_AT_MINUS_ONE_POINT_FIVE_KO, K.HERO_EX_UNFAEHIG_THRESHOLD,
  'heroExWappenTemplate', 'heroExWappenOverride', 'heroExWappenSlot9',
]

/** Persönliche Einstellungen eines Helden (nicht Teil einer Vorlage). */
const SETTING_KEYS = [
  K.HERO_EX_W6, K.HERO_EX_TEMPLATE, K.HERO_EX_AU_MAX, K.HERO_EX_SHOW_AU,
  K.HERO_EX_FRONTAL, K.HERO_EX_UNFAEHIG_OFF, K.HERO_EX_UNFAEHIG_MARK_FIELDS,
  K.HERO_EX_UNFAEHIG_FIXED_FIELDS,
  'heroExtraAngCount', 'heroExtraParCount', 'heroAbwSplit', 'heroAtPenaltyZat',
  'heroAtPenaltyPaAt', 'heroPaAtAllowed', 'heroPlayerSettingsAllowed',
  'convertAllowFirstPhase', 'convertAllowEntireRound', 'convertAnytimeEnabled',
  'heroDistClassXSchritt', 'heroDistRingVisible', 'heroCustomDist',
  'heroBgColor', 'heroGroup', 'heroIniNegAngMode', 'heroActionPoolAng',
  'heroActionPoolAbw', 'heroActionPoolMax', 'modDisplayMode', 'heroFaMax', 'heroPaPenaltyAtPa',
  'heroIniNegActionsLost', 'heroExtraAngPhaseOffset', 'heroSecondAoPhaseOffset',
]

/** Aktueller Zustand; beim Laden abwählbar. */
const STATE_KEYS = [
  K.HERO_EX_LE, K.HERO_EX_AE, K.HERO_EX_KE, K.HERO_EX_AU, K.HERO_EX_SP, K.HERO_EX_TZ,
  HERO_EX_MODS, 'hzKampfnotiz', 'heroExAutoSuppressed', 'heroExBundleOrigin',
  'heroExLastSafeLe',
]

const isWound = (key) => ZONE_KEY.test(key) && key.endsWith('W')
const isArmor = (key) => ZONE_KEY.test(key) && key.endsWith('Rs')
const isStateKey = (key) => STATE_KEYS.includes(key) || isWound(key)
const isValueKey = (key) => VALUE_KEYS.includes(key) || isArmor(key)
const isHeroKey = (key) => isValueKey(key) || isStateKey(key) || SETTING_KEYS.includes(key)

const BAD_NAMES = new Set(['__proto__', 'constructor', 'prototype'])
const STRUCTURED = new Set([
  'heroExWappenOverride', 'heroExWappenSlot9', HERO_EX_MODS, 'heroGroup',
  'heroDistRingVisible', 'heroCustomDist', 'heroExAutoSuppressed',
  'heroExBundleOrigin', K.HERO_EX_UNFAEHIG_MARK_FIELDS, K.HERO_EX_UNFAEHIG_FIXED_FIELDS,
])
const COLOR = /^[#a-zA-Z0-9(),.% -]{0,40}$/

/** Kopie aus reinen JSON-Werten mit begrenzter Größe; sonst `undefined`. */
function clean(value, depth = 0) {
  if (typeof value === 'string') return value.slice(0, 1000)
  if (typeof value === 'boolean' || value === null) return value
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined
  if (typeof value !== 'object' || depth > 5) return undefined
  if (Array.isArray(value)) {
    return value.slice(0, 100).map((v) => clean(v, depth + 1)).filter((v) => v !== undefined)
  }
  const out = {}
  for (const [key, v] of Object.entries(value).slice(0, 100)) {
    const next = BAD_NAMES.has(key) ? undefined : clean(v, depth + 1)
    if (next === undefined) continue
    if (key === 'chipColor' && !(typeof next === 'string' && COLOR.test(next))) continue
    out[key] = next
  }
  return out
}

function cleanField(key, raw) {
  const value = clean(raw)
  if (value === undefined || value === null) return undefined
  if (!STRUCTURED.has(key) && typeof value === 'object') return undefined
  if (key === 'heroBgColor' && !COLOR.test(String(value))) return undefined
  if (key === 'heroExWappenOverride') {
    return Array.isArray(value) && value.length ? normalizeWappenDefs(value) : undefined
  }
  if (key === 'heroExWappenSlot9') return normalizeSlot9Def(value) ?? undefined
  if (key === HERO_EX_MODS) {
    if (!Array.isArray(value)) return undefined
    return value.filter((m) => m && MOD_FIELDS.includes(m.field) && Number.isFinite(m.delta))
  }
  return value
}

/** Nur bekannte Heldenfelder mit gültigem Inhalt. */
export function sanitizeHeroData(raw) {
  const out = {}
  if (!raw || typeof raw !== 'object') return out
  for (const [key, v] of Object.entries(raw)) {
    const value = isHeroKey(key) ? cleanField(key, v) : undefined
    if (value !== undefined) out[key] = value
  }
  return out
}

/** Anteil eines Heldendatensatzes, der eine Vorlage ausmacht. */
export function templateDataFromHero(meta) {
  const data = Object.fromEntries(
    Object.entries(sanitizeHeroData(meta)).filter(([key]) => isValueKey(key))
  )
  if (data[K.HERO_EX_AE_MAX] === undefined && data[K.HERO_EX_SHOW_AE] === undefined) {
    data[K.HERO_EX_SHOW_AE] = '0'
  }
  return data
}

function bumpRevision(m) {
  const rev = Number(m[K.HERO_EX_REV])
  m[K.HERO_EX_REV] = (Number.isFinite(rev) ? rev : 0) + 1
}

/** Aktuelle Werte ohne Angabe auf das Maximum setzen. */
function fillCurrentFromMax(m) {
  for (const { keys } of TEMPLATE_VALUE_FIELDS) {
    const [current, max] = keys
    if (max && m[current] === undefined && m[max] !== undefined) m[current] = m[max]
  }
  if (m[K.HERO_EX_KE] === undefined && m[K.HERO_EX_KE_MAX] !== undefined) {
    m[K.HERO_EX_KE] = m[K.HERO_EX_KE_MAX]
  }
}

/**
 * Helden aus einer Datei ins Token-Meta schreiben. Kampfstand bleibt unberührt.
 *
 * @param {Record<string, unknown>} m
 * @param {Record<string, unknown>} data
 * @param {{ withState: boolean }} opts
 */
export function applyHeroData(m, data, { withState }) {
  const next = sanitizeHeroData(data)
  for (const key of Object.keys(m)) {
    if (isHeroKey(key) && (withState || !isStateKey(key))) delete m[key]
  }
  for (const [key, value] of Object.entries(next)) {
    if (withState || !isStateKey(key)) m[key] = value
  }
  fillCurrentFromMax(m)
  bumpRevision(m)
}

/**
 * Eigene Vorlage anwenden. `fresh` = volle Werte, keine Wunden und Mods.
 *
 * @param {Record<string, unknown>} m
 * @param {{ name: string, data: Record<string, unknown> }} template
 * @param {{ fresh: boolean, w6: number }} opts
 */
export function applyOwnTemplateToMeta(m, template, { fresh, w6 }) {
  for (const key of Object.keys(m)) {
    if (isValueKey(key) || (fresh && isStateKey(key))) delete m[key]
  }
  Object.assign(m, templateDataFromHero(template.data))
  fillCurrentFromMax(m)
  m[K.HERO_EX_W6] = String(w6)
  m[K.HERO_EX_TEMPLATE] = `own:${template.name}`
  bumpRevision(m)
}

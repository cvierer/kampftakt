/**
 * Heldenwerte aus dem Token-Meta lesen, ohne Oberfläche — auch für das
 * Hintergrundskript der Mod-Zonen.
 */
import {
  HERO_DEATH_AT_MINUS_ONE_POINT_FIVE_KO,
  HERO_DEATH_MODE,
  HERO_EX_A,
  HERO_EX_AE,
  HERO_EX_AEKE_LEGACY,
  HERO_EX_AE_MAX,
  HERO_EX_AT,
  HERO_EX_AU,
  HERO_EX_AU_MAX,
  HERO_EX_BE,
  HERO_EX_CH,
  HERO_EX_ENERGY_MODE,
  HERO_EX_EXTRA_FIELD,
  HERO_EX_FF,
  HERO_EX_FK,
  HERO_EX_FRONTAL,
  HERO_EX_GE,
  HERO_EX_GS,
  HERO_EX_GW,
  HERO_EX_IB,
  HERO_EX_IN,
  HERO_EX_KE,
  HERO_EX_KE_MAX,
  HERO_EX_KK,
  HERO_EX_KL,
  HERO_EX_KO,
  HERO_EX_LE,
  HERO_EX_LE_MAX,
  HERO_EX_LO,
  HERO_EX_MR,
  HERO_EX_MU,
  HERO_EX_PA,
  HERO_EX_SHOW_AE,
  HERO_EX_SHOW_AU,
  HERO_EX_SHOW_FK,
  HERO_EX_SP,
  HERO_EX_TEMPLATE,
  HERO_EX_TP,
  HERO_EX_TZ,
  HERO_EX_UNFAEHIG_FIXED_FIELDS,
  HERO_EX_UNFAEHIG_MARK_FIELDS,
  HERO_EX_UNFAEHIG_THRESHOLD,
  HERO_EX_W6,
  HERO_EX_WS,
} from './heroExMetaKeys.js'
import { HERO_TEMPLATES } from './heroTemplates.js'
import { readHitZoneBundle } from './hitZoneMeta.js'
import { TRACKER_ITEM_META_KEY } from './participants.js'
import { getRoomSettings } from './roomSettings.js'
import { effectiveWappenForHero, HERO_EX_WAPPEN_TEMPLATE } from './wappenDefs.js'

export function strOrEmpty(v) {
  if (v === undefined || v === null) return ''
  return String(v)
}

const UNFAEHIG_MARK_DEFAULT_FIELDS = ['at', 'pa', 'a', 'tp', 'fk', 'gs']

export const UNFAEHIG_FIXED_ALLOWED_FIELDS = ['at', 'pa', 'a', 'tp', 'fk', 'gs']

export function isVierbeinerTemplateMeta(meta) {
  return String(meta?.[HERO_EX_WAPPEN_TEMPLATE] ?? '').trim().toLowerCase() === 'vierbeiner'
}

export function defaultUnfaehigThresholdForTemplate(isVierbeiner) {
  return isVierbeiner ? 0 : 5
}

function parseUnfaehigThreshold(raw, isVierbeiner) {
  const t = String(raw ?? '').trim().toLowerCase()
  const n = Math.floor(Number(t.replace(',', '.')))
  if (t && Number.isFinite(n) && n >= 0) return n
  return defaultUnfaehigThresholdForTemplate(isVierbeiner)
}

export function normalizeUnfaehigMarkFields(raw) {
  const txt = String(raw ?? '')
  const fields = txt
    .split(',')
    .map((x) => {
      const t = x.trim().toLowerCase()
      return t === 'aw' ? 'a' : t
    })
    .filter((x) => ['at', 'pa', 'a', 'tp', 'fk', 'gs'].includes(x))
  const unique = fields.length > 0 ? [...new Set(fields)] : [...UNFAEHIG_MARK_DEFAULT_FIELDS]
  if (!unique.includes('gs')) unique.push('gs')
  return unique
}

export function normalizeUnfaehigFixedFields(raw) {
  // Snapshots liefern das bereits geparste Objekt zurück, Meta den Text.
  const txt =
    raw && typeof raw === 'object'
      ? Object.entries(raw)
          .map(([field, value]) => `${field}=${value}`)
          .join(',')
      : String(raw ?? '')
  const out = {}
  for (const part of txt.split(',')) {
    const [kRaw, vRaw] = part.split('=')
    const k = String(kRaw ?? '').trim().toLowerCase()
    const n = Math.floor(Number(String(vRaw ?? '').trim().replace(',', '.')))
    if (UNFAEHIG_FIXED_ALLOWED_FIELDS.includes(k) && Number.isFinite(n)) out[k] = n
  }
  if (!Number.isFinite(Number(out.gs))) out.gs = 1
  return out
}

export function readHeroExtraField(meta) {
  const raw = String(meta?.[HERO_EX_EXTRA_FIELD] ?? '')
    .trim()
    .toLowerCase()
  if (raw === 'ke' || raw === 'gw' || raw === 'lo') return raw
  const energyModeRaw = String(meta?.[HERO_EX_ENERGY_MODE] ?? '')
    .trim()
    .toLowerCase()
  if (energyModeRaw === 'ke') return 'ke'
  return 'none'
}

/**
 * Eigene Einstellung geht vor. Sonst entfällt das AE-Kästchen, wenn die angewendete Vorlage kein AE hat und am Token
 * auch keines eingetragen ist. Ohne Vorlage bleibt es für eigene Werte stehen.
 */
function readHeroShowAe(meta, ae, aeMax) {
  const own = String(meta?.[HERO_EX_SHOW_AE] ?? '')
  if (own === '1') return true
  if (own === '0') return false
  const template = HERO_TEMPLATES.find((t) => t.name === meta?.[HERO_EX_TEMPLATE])
  if (!template) return true
  return [template.values.ae, ae, aeMax].some((v) => v !== '' && v !== '0')
}

/**
 * @param {Record<string, unknown> | undefined} meta
 */
export function readHeroExpandSnapshot(meta) {
  const frontalRaw = meta?.[HERO_EX_FRONTAL]
  const frontal =
    frontalRaw === undefined || frontalRaw === null
      ? true
      : !['0', 'false', 'nein', 'off'].includes(
          String(frontalRaw).trim().toLowerCase()
        )
  const extraField = readHeroExtraField(meta)
  const aeVal = strOrEmpty(meta?.[HERO_EX_AE])
  const keVal = strOrEmpty(meta?.[HERO_EX_KE])
  const gwVal = strOrEmpty(meta?.[HERO_EX_GW])
  const loVal = strOrEmpty(meta?.[HERO_EX_LO])
  const aeKeLegacy = strOrEmpty(meta?.[HERO_EX_AEKE_LEGACY])
  const energyModeRaw = String(meta?.[HERO_EX_ENERGY_MODE] ?? '')
    .trim()
    .toLowerCase()
  const aeResolved = aeVal || (extraField !== 'ke' ? aeKeLegacy : '')
  const keResolved =
    keVal || (extraField === 'ke' && energyModeRaw === 'ke' ? aeKeLegacy : keVal)
  const showFkRaw = String(meta?.[HERO_EX_SHOW_FK] ?? '')
    .trim()
    .toLowerCase()
  const wappenTemplate = String(meta?.[HERO_EX_WAPPEN_TEMPLATE] ?? '')
    .trim()
    .toLowerCase()
  const showFkDefault = wappenTemplate !== 'vierbeiner'
  const showFk =
    showFkRaw === ''
      ? showFkDefault
      : !['0', 'false', 'off', 'no', 'nein'].includes(showFkRaw)
  const showAuRaw = String(meta?.[HERO_EX_SHOW_AU] ?? '').trim().toLowerCase()
  const showAu =
    showAuRaw === '1' || ['true', 'on', 'yes', 'ja'].includes(showAuRaw)
  const isVierbeiner = isVierbeinerTemplateMeta(meta)
  const unfaehigThreshold = parseUnfaehigThreshold(
    meta?.[HERO_EX_UNFAEHIG_THRESHOLD],
    isVierbeiner
  )
  const unfaehigMarkFields = normalizeUnfaehigMarkFields(
    meta?.[HERO_EX_UNFAEHIG_MARK_FIELDS]
  )
  const unfaehigFixedFields = normalizeUnfaehigFixedFields(
    meta?.[HERO_EX_UNFAEHIG_FIXED_FIELDS]
  )
  const room = getRoomSettings()
  const wappenDefs = effectiveWappenForHero(meta, room)
  return {
    at: strOrEmpty(meta?.[HERO_EX_AT]),
    pa: strOrEmpty(meta?.[HERO_EX_PA]),
    a: strOrEmpty(meta?.[HERO_EX_A]),
    le: strOrEmpty(meta?.[HERO_EX_LE]),
    leMax: strOrEmpty(meta?.[HERO_EX_LE_MAX]),
    auMax: strOrEmpty(meta?.[HERO_EX_AU_MAX]),
    aeMax: strOrEmpty(meta?.[HERO_EX_AE_MAX]),
    keMax: strOrEmpty(meta?.[HERO_EX_KE_MAX]),
    ae: aeResolved || aeKeLegacy,
    ke: keResolved,
    showAe: readHeroShowAe(
      meta,
      aeResolved || aeKeLegacy,
      strOrEmpty(meta?.[HERO_EX_AE_MAX])
    ),
    gw: gwVal,
    lo: loVal,
    extraField,
    au: strOrEmpty(meta?.[HERO_EX_AU]),
    ko: strOrEmpty(meta?.[HERO_EX_KO]),
    tp: strOrEmpty(meta?.[HERO_EX_TP]),
    sp: strOrEmpty(meta?.[HERO_EX_SP]),
    tz: strOrEmpty(meta?.[HERO_EX_TZ]),
    frontal,
    fk: strOrEmpty(meta?.[HERO_EX_FK]),
    showFk,
    showAu,
    unfaehigThreshold,
    unfaehigMarkFields,
    unfaehigFixedFields,
    deathMode: strOrEmpty(meta?.[HERO_DEATH_MODE]),
    deathAtMinusOnePointFiveKo: strOrEmpty(
      meta?.[HERO_DEATH_AT_MINUS_ONE_POINT_FIVE_KO]
    ),
    gs: strOrEmpty(meta?.[HERO_EX_GS]),
    mr: strOrEmpty(meta?.[HERO_EX_MR]),
    ib: strOrEmpty(meta?.[HERO_EX_IB]),
    be: strOrEmpty(meta?.[HERO_EX_BE]),
    w6: strOrEmpty(meta?.[HERO_EX_W6]),
    ws: strOrEmpty(meta?.[HERO_EX_WS]),
    mu: strOrEmpty(meta?.[HERO_EX_MU]),
    kl: strOrEmpty(meta?.[HERO_EX_KL]),
    inn: strOrEmpty(meta?.[HERO_EX_IN]),
    ch: strOrEmpty(meta?.[HERO_EX_CH]),
    ff: strOrEmpty(meta?.[HERO_EX_FF]),
    ge: strOrEmpty(meta?.[HERO_EX_GE]),
    kk: strOrEmpty(meta?.[HERO_EX_KK]),
    hitZones: readHitZoneBundle(meta, TRACKER_ITEM_META_KEY, wappenDefs),
    wappenDefs,
  }
}

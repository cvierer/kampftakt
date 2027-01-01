/**
 * Zentrale Feldliste der Kämpfer-Vorlagen.
 *
 * Jeder Heldenblock-Schlüssel aus `heroExMetaKeys.js` muss hier genau einer
 * Gruppe zugeordnet sein (Test: `heroTemplateFields.test.js`). Neue Werte also
 * immer hier eintragen.
 */
import * as K from './heroExMetaKeys.js'

/**
 * Werte aus der Vorlage. `column` = CSV-Spalte (`null` = separat gepflegt).
 * Bei zwei Schlüsseln ist der erste der aktuelle Wert, der zweite das Maximum.
 */
export const TEMPLATE_VALUE_FIELDS = Object.freeze([
  { id: 'mu', column: 'MU', keys: [K.HERO_EX_MU] },
  { id: 'kl', column: 'KL', keys: [K.HERO_EX_KL] },
  { id: 'inn', column: 'IN', keys: [K.HERO_EX_IN] },
  { id: 'ch', column: 'CH', keys: [K.HERO_EX_CH] },
  { id: 'ff', column: 'FF', keys: [K.HERO_EX_FF] },
  { id: 'ge', column: 'GE', keys: [K.HERO_EX_GE] },
  { id: 'ko', column: 'KO', keys: [K.HERO_EX_KO] },
  { id: 'kk', column: 'KK', keys: [K.HERO_EX_KK] },
  { id: 'le', column: 'LE', keys: [K.HERO_EX_LE, K.HERO_EX_LE_MAX] },
  { id: 'ae', column: 'AE', keys: [K.HERO_EX_AE, K.HERO_EX_AE_MAX] },
  { id: 'mr', column: 'MR', keys: [K.HERO_EX_MR] },
  { id: 'ws', column: 'WS', keys: [K.HERO_EX_WS] },
  { id: 'ib', column: 'IB', keys: [K.HERO_EX_IB] },
  { id: 'gs', column: 'GS', keys: [K.HERO_EX_GS] },
  { id: 'be', column: 'BE', keys: [K.HERO_EX_BE] },
  { id: 'at', column: 'AT', keys: [K.HERO_EX_AT] },
  { id: 'pa', column: 'PA', keys: [K.HERO_EX_PA] },
  { id: 'a', column: 'AW', keys: [K.HERO_EX_A] },
  { id: 'tp', column: 'TP', keys: [K.HERO_EX_TP] },
  { id: 'fk', column: null, keys: [K.HERO_EX_FK] },
])

/** Beim Anwenden gesetzt oder zurückgesetzt, aber kein Tabellenwert. */
export const TEMPLATE_MANAGED_KEYS = Object.freeze([
  K.HERO_EX_W6,
  K.HERO_EX_SHOW_FK,
  K.HERO_EX_SHOW_AE,
  K.HERO_DEATH_MODE,
  K.HERO_DEATH_AT_MINUS_ONE_POINT_FIVE_KO,
  K.HERO_EX_UNFAEHIG_THRESHOLD,
  K.HERO_EX_REV,
  K.HERO_EX_SP,
  K.HERO_EX_TZ,
  K.HERO_EX_KE,
  K.HERO_EX_KE_MAX,
  K.HERO_EX_EXTRA_FIELD,
  K.HERO_EX_GW,
  K.HERO_EX_LO,
  K.HERO_EX_TEMPLATE,
])

/** Bewusst nicht Teil einer Vorlage (persönliche Einstellungen, Legacy). */
export const TEMPLATE_UNTOUCHED_KEYS = Object.freeze([
  K.HERO_EX_AU,
  K.HERO_EX_AU_MAX,
  K.HERO_EX_SHOW_AU,
  K.HERO_EX_ENERGY_MODE,
  K.HERO_EX_FRONTAL,
  K.HERO_EX_UNFAEHIG_OFF,
  K.HERO_EX_UNFAEHIG_MARK_FIELDS,
  K.HERO_EX_UNFAEHIG_FIXED_FIELDS,
  K.HERO_EX_G,
  K.HERO_EX_B,
  K.HERO_EX_C,
  K.HERO_EX_ZUSATZ,
  K.HERO_EX_WAPPEN_RS,
  K.HERO_EX_WAPPEN_WUNDEN,
  K.HERO_EX_AMOD,
  K.HERO_EX_BMOD,
  K.HERO_EX_CMOD,
  K.HERO_EX_AEKE_LEGACY,
  K.HERO_EX_WUNDEN_ANZ,
  K.HERO_EX_WUNDEN_ORT,
  K.HERO_EX_WUNDEN_LEGACY,
])

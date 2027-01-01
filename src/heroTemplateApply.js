/**
 * Kämpfer-Vorlage auf Tokens anwenden (inkl. Aufnahme in die Kampfliste).
 */
import OBR from '@owlbear-rodeo/sdk'
import { getCombat } from './combatRoom.js'
import { newTrackerMeta } from './contextMenu.js'
import { isGmSync } from './editAccess.js'
import {
  HERO_EX_AUTO_SUPPRESSED,
  HERO_EX_BUNDLE_ORIGIN,
  HERO_EX_LAST_SAFE_LE,
  refreshAutoBundlesForItem,
} from './heroAutoMods.js'
import { applyOwnTemplateToMeta } from './heroData.js'
import * as K from './heroExMetaKeys.js'
import { HERO_EX_MODS } from './heroExMods.js'
import { TEMPLATE_VALUE_FIELDS } from './heroTemplateFields.js'
import {
  HERO_TEMPLATES,
  templateArmor,
  templateZoneSetup,
} from './heroTemplates.js'
import { HZ_KAMPFNOTIZ, hzRsKey } from './hitZoneMeta.js'
import { computeIniFromIbBeW6 } from './iniCompute.js'
import { applyIniNegativePoolShiftForMetaMutation } from './krCounters.js'
import { applyIniLockCharges, isHeroIniBelowZero } from './krIniLock.js'
import { ensureZaoRootsForIni } from './krZaoRootEnsure.js'
import { TRACKER_ITEM_META_KEY, ZONE_ENTRY_KEY } from './participants.js'
import { findOwnTemplate } from './ownTemplates.js'
import { getRoomSettings } from './roomSettings.js'
import {
  cleanupOrphanHitZoneKeys,
  HERO_EX_WAPPEN_OVERRIDE,
  HERO_EX_WAPPEN_SLOT9,
  HERO_EX_WAPPEN_TEMPLATE,
} from './wappenDefs.js'

const HIT_ZONE_KEY = /^hz[A-Z][A-Za-z0-9_-]*?(Rs|W)$/

export function rollW6(random = Math.random) {
  return 1 + Math.floor(random() * 6)
}

/** Zusatzfeld (genau eines): KE, sonst Loyalität, sonst Gefahrenwert. */
function applyExtraField(m, template, fresh) {
  const keysByField = {
    ke: [K.HERO_EX_KE, K.HERO_EX_KE_MAX],
    lo: [K.HERO_EX_LO],
    gw: [K.HERO_EX_GW],
  }
  const field = ['ke', 'lo', 'gw'].find((id) => template[id])
  // Ohne Zusatzwert: KE eines Vorgängers immer abräumen, LO/GW nur beim frischen Gegner.
  const previous = m[K.HERO_EX_EXTRA_FIELD]
  if (!field && previous !== 'ke' && !(fresh && keysByField[previous])) return

  for (const [id, keys] of Object.entries(keysByField)) {
    if (id !== field) for (const key of keys) delete m[key]
  }
  if (!field) {
    delete m[K.HERO_EX_EXTRA_FIELD]
    return
  }
  const [current, max] = keysByField[field]
  m[K.HERO_EX_EXTRA_FIELD] = field
  if (max) m[max] = template[field]
  if (fresh || m[current] === undefined) m[current] = template[field]
}

/**
 * Reiner Meta-Mutator.
 *
 * @param {Record<string, unknown>} m Tracker-Metadaten (mutiert)
 * @param {(typeof HERO_TEMPLATES)[number]} template
 * @param {{ fresh: boolean, w6: number, room?: unknown }} opts
 */
export function applyTemplateToMeta(m, template, { fresh, w6, room }) {
  for (const { id, keys } of TEMPLATE_VALUE_FIELDS) {
    const value = template.values[id]
    const empty = value === '' || (id === 'ae' && value === '0')
    const [current, max] = keys
    if (empty) {
      for (const key of keys) delete m[key]
    } else if (max) {
      m[max] = value
      if (fresh || m[current] === undefined) m[current] = value
    } else {
      m[current] = value
    }
  }
  m[K.HERO_EX_W6] = String(w6)

  applyExtraField(m, template, fresh)
  m[K.HERO_EX_TEMPLATE] = template.name
  delete m[K.HERO_EX_SHOW_AE]

  // Tier-Regeln setzen; eigene Einstellungen bei Humanoiden bleiben erhalten.
  const wasBeast = m[K.HERO_DEATH_MODE] === 'lt0' && m[K.HERO_EX_SHOW_FK] === '0'
  if (template.beast) {
    m[K.HERO_EX_SHOW_FK] = '0'
    m[K.HERO_DEATH_MODE] = 'lt0'
    m[K.HERO_EX_UNFAEHIG_THRESHOLD] = '0'
    delete m[K.HERO_DEATH_AT_MINUS_ONE_POINT_FIVE_KO]
  } else {
    delete m[K.HERO_EX_SHOW_FK]
    if (wasBeast) {
      delete m[K.HERO_DEATH_MODE]
      delete m[K.HERO_EX_UNFAEHIG_THRESHOLD]
    }
  }

  for (const key of Object.keys(m)) {
    const zone = HIT_ZONE_KEY.exec(key)
    if (zone && (fresh || zone[1] === 'Rs')) delete m[key]
  }
  const zones = templateZoneSetup(template.body)
  delete m[HERO_EX_WAPPEN_SLOT9]
  if (zones.template) m[HERO_EX_WAPPEN_TEMPLATE] = zones.template
  else delete m[HERO_EX_WAPPEN_TEMPLATE]
  if (zones.override) m[HERO_EX_WAPPEN_OVERRIDE] = zones.override
  else delete m[HERO_EX_WAPPEN_OVERRIDE]
  for (const [zoneId, rs] of Object.entries(templateArmor(template))) {
    m[hzRsKey(zoneId)] = rs
  }
  cleanupOrphanHitZoneKeys(m, room)

  if (fresh) {
    delete m[HERO_EX_MODS]
    delete m[HERO_EX_AUTO_SUPPRESSED]
    delete m[HERO_EX_BUNDLE_ORIGIN]
    delete m[ZONE_ENTRY_KEY]
    delete m[HERO_EX_LAST_SAFE_LE]
    delete m[HZ_KAMPFNOTIZ]
    delete m[K.HERO_EX_SP]
    delete m[K.HERO_EX_TZ]
  }
  const rev = Number(m[K.HERO_EX_REV])
  m[K.HERO_EX_REV] = (Number.isFinite(rev) ? rev : 0) + 1
}

/** INI aus IB − BE + W6, nur wenn noch keine eingetragen ist. */
export function fillEmptyInitiative(m) {
  if (String(m.initiative ?? '').trim() !== '') return
  const ini = computeIniFromIbBeW6(m[K.HERO_EX_IB], m[K.HERO_EX_BE], m[K.HERO_EX_W6])
  if (ini === null) return
  const wasBelow = isHeroIniBelowZero(m)
  const combat = getCombat()
  m.initiative = String(Math.round(ini))
  applyIniLockCharges(m)
  if (combat.started) {
    applyIniNegativePoolShiftForMetaMutation(m, wasBelow, isHeroIniBelowZero(m))
  }
  ensureZaoRootsForIni(m, combat.started ? combat.round : null)
}

/**
 * @param {string[]} itemIds
 * @param {string} templateName
 * @param {{ fresh?: boolean }} [opts]
 * @returns {Promise<{ count: number, undo: () => Promise<void> }>}
 */
export async function applyHeroTemplate(itemIds, templateName, { fresh = true } = {}) {
  const own = templateName.startsWith('own:') ? findOwnTemplate(templateName.slice(4)) : null
  const template = own ?? HERO_TEMPLATES.find((t) => t.name === templateName)
  if (!template) throw new Error(`Unbekannte Vorlage: ${templateName}`)
  if (!isGmSync()) throw new Error('Vorlagen kann nur die Spielleitung anwenden.')
  const items = await OBR.scene.items.getItems(itemIds)
  if (items.length === 0) return { count: 0, undo: async () => {} }
  const ids = items.map((item) => item.id)
  const before = new Map(
    items.map((item) => [item.id, item.metadata[TRACKER_ITEM_META_KEY]])
  )
  const room = getRoomSettings()

  await OBR.scene.items.updateItems(ids, (drafts) => {
    for (const d of drafts) {
      if (!d.metadata[TRACKER_ITEM_META_KEY]) {
        d.metadata[TRACKER_ITEM_META_KEY] = newTrackerMeta()
      }
      const m = d.metadata[TRACKER_ITEM_META_KEY]
      if (own) applyOwnTemplateToMeta(m, own, { fresh, w6: rollW6() })
      else applyTemplateToMeta(m, template, { fresh, w6: rollW6(), room })
      fillEmptyInitiative(m)
    }
  })
  for (const id of ids) await refreshAutoBundlesForItem(id)

  const undo = async () => {
    await OBR.scene.items.updateItems(ids, (drafts) => {
      for (const d of drafts) {
        const previous = before.get(d.id)
        if (!previous) {
          delete d.metadata[TRACKER_ITEM_META_KEY]
          continue
        }
        // Höhere Revision, damit offene Heldenblöcke den Rückschritt übernehmen.
        const rev = Number(d.metadata[TRACKER_ITEM_META_KEY]?.[K.HERO_EX_REV])
        d.metadata[TRACKER_ITEM_META_KEY] = {
          ...previous,
          [K.HERO_EX_REV]: (Number.isFinite(rev) ? rev : 0) + 1,
        }
      }
    })
  }
  return { count: ids.length, undo }
}

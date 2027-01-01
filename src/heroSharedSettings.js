/**
 * Zentrale Liste der Helden-Einstellungen, die SL **und** Spieler schreiben.
 * Die SL speichert davon nur selbst Geändertes; das Spielerfenster schreibt
 * ausschließlich diese Felder. Neue Optionen hier eintragen.
 */
import {
  HERO_PA_AT_ALLOWED,
  readPaAtAllowed,
  writeHeroPermission,
} from './heroPlayerSettingsData.js'
import {
  HERO_DEATH_AT_MINUS_ONE_POINT_FIVE_KO,
  HERO_DEATH_MODE,
  HERO_EX_UNFAEHIG_OFF,
  HERO_EX_UNFAEHIG_THRESHOLD,
} from './heroExMetaKeys.js'
import { HERO_EX_WAPPEN_TEMPLATE } from './wappenDefs.js'
import {
  readHeroDistProfiles,
  serializeDistProfiles,
  writeCustomDistProfiles,
} from './heroCustomDist.js'
import {
  readHeroDistClassXSchritt,
  writeHeroDistClassXSchritt,
} from './heroDistClassX.js'
import {
  HERO_DIST_RING_VISIBLE,
  readDistRingVisible,
  writeDistRingVisible,
} from './heroDistRingPrefs.js'
import { HERO_ABW_SPLIT, readAbwSplitSetting } from './krAbwSplit.js'
import { ROUND_END_STEP_ID, ROUND_START_STEP_ID } from './combatStepIds.js'
import { defaultUnfaehigThresholdForTemplate } from './heroSnapshot.js'
import {
  paradeExtraFieldForIndex,
  readHeroExtraAngCount,
  readHeroExtraParCount,
} from './krCounterRead.js'
import { HERO_EXTRA_MAX, KR_PARADE_EXTRA } from './krMetaKeys.js'
import {
  HERO_AT_PENALTY_PA_AT,
  HERO_AT_PENALTY_ZAT,
  readAtPenaltyPaAt,
  readAtPenaltyZat,
} from './navAtPenalty.js'

/** @returns {'none' | 'firstPhase' | 'entireRound'} */
export function readConvertAnnounceMode(meta) {
  if (meta?.convertAllowEntireRound || meta?.convertAnytimeEnabled) {
    return 'entireRound'
  }
  return meta?.convertAllowFirstPhase ? 'firstPhase' : 'none'
}

function writeConvertAnnounceMode(m, mode) {
  delete m.convertAllowFirstPhase
  delete m.convertAllowEntireRound
  delete m.convertAnytimeEnabled
  if (mode === 'firstPhase') m.convertAllowFirstPhase = true
  if (mode === 'entireRound') {
    m.convertAllowEntireRound = true
    m.convertAnytimeEnabled = true
  }
}

function writeParadeCount(m, count) {
  m.heroExtraParCount = count
  delete m.heroExtraPar
  delete m.krExtraChoiceUsed
  for (let i = count; i < HERO_EXTRA_MAX; i++) {
    delete m[paradeExtraFieldForIndex(i)]
  }
  if (count > 0) m[KR_PARADE_EXTRA] = 0
}

const isBeast = (meta) => meta?.[HERO_EX_WAPPEN_TEMPLATE] === 'vierbeiner'

/** @returns {'lt0' | 'minusKo' | 'minusOnePointFiveKo'} */
export function readDeathMode(meta) {
  const v = String(meta?.[HERO_DEATH_MODE] ?? '').trim().toLowerCase()
  if (v === 'lt0') return 'lt0'
  if (v === 'minusko') return 'minusKo'
  if (v === 'minusonepointfiveko') return 'minusOnePointFiveKo'
  const legacy = String(meta?.[HERO_DEATH_AT_MINUS_ONE_POINT_FIVE_KO] ?? '')
    .trim()
    .toLowerCase()
  if (['1', 'true', 'on', 'yes', 'ja'].includes(legacy)) {
    return 'minusOnePointFiveKo'
  }
  return isBeast(meta) ? 'lt0' : 'minusKo'
}

export function readUnfaehigThreshold(meta) {
  const t = String(meta?.[HERO_EX_UNFAEHIG_THRESHOLD] ?? '').trim()
  const n = Math.floor(Number(t.replace(',', '.')))
  if (t && Number.isFinite(n) && n >= 0) return n
  return defaultUnfaehigThresholdForTemplate(isBeast(meta))
}

/** Mehr als 1 Zusatzaktion legt allein die SL fest. */
const countMayBeWritten = (read) => (m) => read(m) <= 1

/**
 * `lockedInCombat`: für Spieler im Kampf gesperrt.
 * `playerMayWrite`: zusätzliche Sperre nur für das Spielerfenster.
 */
export const SHARED_HERO_SETTINGS = Object.freeze({
  heroExtraAngCount: {
    read: readHeroExtraAngCount,
    write: (m, v) => {
      m.heroExtraAngCount = v
      delete m.heroExtraAng
    },
    lockedInCombat: true,
    playerMayWrite: countMayBeWritten(readHeroExtraAngCount),
  },
  heroExtraParCount: {
    read: readHeroExtraParCount,
    write: writeParadeCount,
    lockedInCombat: true,
    playerMayWrite: countMayBeWritten(readHeroExtraParCount),
  },
  /* Ansage zu Rundenbeginn: nur dort (oder außerhalb des Kampfs) änderbar. */
  abwSplit: {
    read: readAbwSplitSetting,
    write: (m, v) => {
      if (v === 2 || v === 3) m[HERO_ABW_SPLIT] = v
      else delete m[HERO_ABW_SPLIT]
    },
    lockedWhile: (combat) =>
      Boolean(combat?.started) &&
      !combat.roundIntroPending &&
      combat.currentItemId !== ROUND_START_STEP_ID &&
      combat.currentItemId !== ROUND_END_STEP_ID,
  },
  atPenaltyZat: {
    read: readAtPenaltyZat,
    write: (m, v) => {
      m[HERO_AT_PENALTY_ZAT] = v
    },
  },
  paAtAllowed: {
    read: readPaAtAllowed,
    write: (m, v) => writeHeroPermission(m, HERO_PA_AT_ALLOWED, v),
  },
  atPenaltyPaAt: {
    read: readAtPenaltyPaAt,
    write: (m, v) => {
      m[HERO_AT_PENALTY_PA_AT] = v
    },
  },
  convertAnnounceMode: {
    read: readConvertAnnounceMode,
    write: writeConvertAnnounceMode,
    lockedInCombat: true,
  },
  unfaehigEnabled: {
    read: (m) => m?.[HERO_EX_UNFAEHIG_OFF] !== true,
    write: (m, v) => {
      if (v) delete m[HERO_EX_UNFAEHIG_OFF]
      else m[HERO_EX_UNFAEHIG_OFF] = true
    },
    lockedInCombat: true,
  },
  unfaehigThreshold: {
    read: readUnfaehigThreshold,
    write: (m, v) => {
      m[HERO_EX_UNFAEHIG_THRESHOLD] = String(Math.max(0, Math.floor(Number(v)) || 0))
    },
    lockedInCombat: true,
  },
  deathMode: {
    read: readDeathMode,
    write: (m, v) => {
      m[HERO_DEATH_MODE] = v
      delete m[HERO_DEATH_AT_MINUS_ONE_POINT_FIVE_KO]
    },
    lockedInCombat: true,
    /* „Tod bei LE ≤ 0“ setzt und ändert nur die SL. */
    playerMayWrite: (m, v) => readDeathMode(m) !== 'lt0' && v !== 'lt0',
  },
  /* Karte: reine Anzeige, daher auch im Kampf änderbar. Werte als Zeichenkette. */
  distRings: {
    read: (m) => JSON.stringify(readDistRingVisible(m)),
    write: (m, v) => {
      /* Alter Sammelschalter aus: Profile bleiben ausgeblendet. */
      if (m[HERO_DIST_RING_VISIBLE]?.custom === false) {
        writeCustomDistProfiles(m, readHeroDistProfiles(m))
      }
      writeDistRingVisible(m, JSON.parse(v))
    },
  },
  distOwnSchritt: {
    read: (m) => String(readHeroDistClassXSchritt(m) ?? ''),
    write: writeHeroDistClassXSchritt,
  },
  distProfiles: {
    read: (m) => serializeDistProfiles(readHeroDistProfiles(m)),
    write: (m, v) => {
      writeCustomDistProfiles(m, JSON.parse(v))
      if (m[HERO_DIST_RING_VISIBLE]) {
        writeDistRingVisible(m, readDistRingVisible(m))
      }
    },
  },
})

export function readSharedHeroValues(meta) {
  return Object.fromEntries(
    Object.entries(SHARED_HERO_SETTINGS).map(([key, def]) => [key, def.read(meta)])
  )
}

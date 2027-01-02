import OBR from '@owlbear-rodeo/sdk'
import { isGmSync } from './editAccess.js'
import { TRACKER_ID } from './participants.js'
import {
  cloneDefaultWappenDefs,
  normalizeWappenDefs,
} from './wappenDefs.js'

const ROOM_SETTINGS_KEY = `${TRACKER_ID}/roomSettings`

function initiativeNumeric(iniStr) {
  const n = Number(String(iniStr ?? '').trim().replace(',', '.'))
  return Number.isFinite(n) ? n : NaN
}

/**
 * Hausregel (Standard an): bei INI **strikt über** 20 / 30 je eine zusätzliche
 * Freie Aktion (max. 4). INI genau 20/30 erhält die jeweils niedrigere Stufe.
 * Ohne Regel: maximal 2 „Klicks“ (Zyklus 0…2).
 */
export function faMaxForInitiative(iniStr, highIniFreeActionsEnabled) {
  if (!highIniFreeActionsEnabled) return 2
  const n = initiativeNumeric(iniStr)
  if (!Number.isFinite(n)) return 2
  let x = 2
  if (n > 20) x++
  if (n > 30) x++
  if (n > 40) x++
  return Math.min(4, x)
}

function defaultSettings() {
  return {
    /** Zusätzliche F.A. bei hoher Initiative (siehe faMaxForInitiative). */
    highIniFreeActions: true,
    /** Verbrauchte Paraden und freie Aktionen neben der INI zeigen. */
    showActionStamps: true,
    /** Orientierungsringe unter den Helden auf der Karte. */
    showOrientationRings: true,
    /** L.H. mit fester Dauer: Zahlenfeld in der Kampfliste. */
    showLhCounter: false,
    /** Sonstige Aktionen in Folge zählen (Zahl am Stern, siehe starChain.js). */
    countStarChain: true,
    /**
     * Verdeckte Ansage: Spieler sehen Aktion und Schilde schnellerer Kämpfer
     * erst, wenn diese an der Reihe sind (siehe announceVisibility.js).
     */
    concealAnnouncements: true,
    /**
     * Globaler Schloss-Zustand für die Umwandlungs-Pfeile (nur SL setzbar).
     * - 'open':   Alle Spieler dürfen umwandeln, solange sie Owner sind.
     * - 'auto':   Spieler dürfen am Beginn der Kampfrunde immer umwandeln;
     *             dazwischen entscheidet die jeweilige Helden-Einstellung
     *             (`convertAllowFirstPhase` / `convertAllowEntireRound`).
     * - 'closed': Spieler dürfen die Umwandlungs-Pfeile nicht mehr nutzen.
     * Die SL ist vom Schloss nicht betroffen.
     */
    convertLockState: 'auto',
    /**
     * Globale Wappen-/Trefferzonen-Definition. Liste mit max 8 Einträgen
     * (siehe `wappenDefs.js`). Kann pro Held über das Tracker-Item-Meta
     * `heroExWappenOverride` überschrieben werden. Wenn nicht gesetzt oder
     * leer, gelten die heute hartkodierten 8 Default-Zonen 1:1.
     */
    wappenDefs: cloneDefaultWappenDefs(),
  }
}

const VALID_CONVERT_LOCK_STATES = new Set(['open', 'auto', 'closed'])

export function nextConvertLockState(cur) {
  if (cur === 'open') return 'auto'
  if (cur === 'auto') return 'closed'
  return 'open'
}

function normalize(raw) {
  const d = defaultSettings()
  if (!raw || typeof raw !== 'object') return d
  return {
    ...d,
    /* Ein altes „aus“ ohne Merkmal wurde nur mitgespeichert, nie gewählt. */
    highIniFreeActions:
      raw.highIniFaChosen !== true || raw.highIniFreeActions !== false,
    highIniFaChosen: true,
    showActionStamps: raw.showActionStamps !== false,
    showOrientationRings: raw.showOrientationRings !== false,
    showLhCounter: raw.showLhCounter === true,
    countStarChain: raw.countStarChain !== false,
    concealAnnouncements: raw.concealAnnouncements !== false,
    convertLockState: VALID_CONVERT_LOCK_STATES.has(raw.convertLockState)
      ? raw.convertLockState
      : d.convertLockState,
    wappenDefs: normalizeWappenDefs(raw.wappenDefs),
  }
}

let cache = defaultSettings()
const listeners = new Set()

function notify() {
  for (const fn of listeners) {
    try {
      fn()
    } catch {
      /* ignore */
    }
  }
}

export function getRoomSettings() {
  return cache
}

export function onRoomSettingsChange(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export async function pullRoomSettingsFromRoom() {
  const meta = await OBR.room.getMetadata()
  const next = normalize(meta[ROOM_SETTINGS_KEY])
  const same =
    next.highIniFreeActions === cache.highIniFreeActions &&
    next.showActionStamps === cache.showActionStamps &&
    next.showOrientationRings === cache.showOrientationRings &&
    next.showLhCounter === cache.showLhCounter &&
    next.countStarChain === cache.countStarChain &&
    next.concealAnnouncements === cache.concealAnnouncements &&
    next.convertLockState === cache.convertLockState &&
    sameWappenDefs(next.wappenDefs, cache.wappenDefs)
  if (same) return
  cache = next
  notify()
}

function sameWappenDefs(a, b) {
  try {
    return JSON.stringify(a) === JSON.stringify(b)
  } catch {
    return a === b
  }
}

export async function patchRoomSettings(mutator) {
  if (!isGmSync()) return
  const meta = await OBR.room.getMetadata()
  const cur = normalize(meta[ROOM_SETTINGS_KEY])
  const proposed = mutator({ ...cur })
  const next = normalize(proposed)
  const stored = { ...next }
  /* Der Standard braucht keinen Platz in den 16 kB Raumdaten. */
  if (sameWappenDefs(next.wappenDefs, normalizeWappenDefs(null))) {
    delete stored.wappenDefs
  }
  await OBR.room.setMetadata({ [ROOM_SETTINGS_KEY]: stored })
  await pullRoomSettingsFromRoom()
}

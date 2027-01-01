/**
 * Merkt, was der Kampf schon durchlaufen hat. „Zurück“ ist reine Navigation;
 * beim erneuten „Weiter“ darf deshalb weder noch einmal gestempelt noch eine
 * schon begonnene Runde erneut aufgefüllt werden. Liegt lokal bei der SL.
 */
import { readRoomLocal, writeRoomLocal } from './roomLocalStorage.js'

const STORAGE_KEY = 'vierp_nav_progress_v1'

const stepKey = (c) =>
  `${c.round}|${c.currentItemId}|${c.currentPhaseLinkId || ''}`

function read() {
  try {
    const raw = JSON.parse(readRoomLocal(STORAGE_KEY) || '{}')
    return {
      round: Number(raw.round) || 0,
      done: Array.isArray(raw.done) ? raw.done : [],
    }
  } catch {
    return { round: 0, done: [] }
  }
}

function write(progress) {
  try {
    writeRoomLocal(STORAGE_KEY, JSON.stringify(progress))
  } catch {
    /* ohne Speicher wie beim ersten Durchlauf */
  }
}

export function clearNavProgress() {
  write({ round: 0, done: [] })
}

export function markRoundStarted(round) {
  const p = read()
  if (round > p.round) write({ ...p, round })
}

export function wasRoundStarted(round) {
  return round <= read().round
}

export function markStepDone(combat) {
  const p = read()
  const key = stepKey(combat)
  if (!p.done.includes(key)) write({ ...p, done: [...p.done, key].slice(-500) })
}

export function wasStepDone(combat) {
  return read().done.includes(stepKey(combat))
}

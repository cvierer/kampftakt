/**
 * Browserspeicher je Raum, damit sich zwei Räume nicht stören. Ein Stand
 * ohne Raumkennung wird beim ersten Schreiben übernommen.
 */
import OBR from '@owlbear-rodeo/sdk'

const roomKey = (base) => (OBR.room?.id ? `${base}:${OBR.room.id}` : base)

export function readRoomLocal(base) {
  return localStorage.getItem(roomKey(base)) ?? localStorage.getItem(base)
}

/** @param {string | null} value `null` löscht den Stand. */
export function writeRoomLocal(base, value) {
  const key = roomKey(base)
  if (value === null) localStorage.removeItem(key)
  else localStorage.setItem(key, value)
  if (key !== base) localStorage.removeItem(base)
}

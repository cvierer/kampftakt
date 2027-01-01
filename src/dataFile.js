/**
 * Dateiformat für Export/Import: Kennung, Art, Version und eine Liste von
 * Einträgen `{ name, data }`.
 */
import { sanitizeHeroData } from './heroData.js'

export const DATA_FILE_VERSION = 1
export const MAX_FILE_CHARS = 2_000_000
const MAX_ENTRIES = 300
export const MAX_NAME_LEN = 60

export function cleanName(name) {
  return String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME_LEN)
}

/** @param {'templates' | 'heroes'} type */
export function buildDataFile(type, entries) {
  return JSON.stringify(
    { app: 'kampftakt', type, version: DATA_FILE_VERSION, entries },
    null,
    1
  )
}

/**
 * @param {string} text
 * @param {'templates' | 'heroes'} type
 * @returns {{ name: string, data: Record<string, unknown> }[]}
 * @throws {Error} mit verständlicher Meldung
 */
export function parseDataFile(text, type) {
  if (String(text).length > MAX_FILE_CHARS) throw new Error('Die Datei ist zu groß.')
  let raw
  try {
    raw = JSON.parse(text)
  } catch {
    throw new Error('Das ist keine gültige Datei (kein lesbares JSON).')
  }
  if (raw?.app !== 'kampftakt' || !Array.isArray(raw.entries)) {
    throw new Error('Die Datei stammt nicht aus diesem Tool.')
  }
  if (raw.type !== type) {
    throw new Error(
      raw.type === 'heroes'
        ? 'Die Datei enthält Helden, keine Vorlagen.'
        : 'Die Datei enthält Vorlagen, keine Helden.'
    )
  }
  if (raw.version !== DATA_FILE_VERSION) {
    throw new Error('Diese Dateiversion wird nicht unterstützt.')
  }
  const entries = raw.entries
    .slice(0, MAX_ENTRIES)
    .map((e) => ({ name: cleanName(e?.name), data: sanitizeHeroData(e?.data) }))
    .filter((e) => e.name && Object.keys(e.data).length > 0)
  if (entries.length === 0) throw new Error('Die Datei enthält keine nutzbaren Einträge.')
  return entries
}

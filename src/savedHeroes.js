/**
 * Gesicherte Helden im Browserspeicher dieses Geräts, ein Eintrag je Held.
 */
import { cleanName } from './dataFile.js'
import { sanitizeHeroData } from './heroData.js'

const STORAGE_KEY = 'kampftakt.savedHeroes'

/** @returns {{ name: string, data: Record<string, unknown> }[]} nach Namen sortiert */
export function readSavedHeroes() {
  try {
    const list = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]')
    if (!Array.isArray(list)) return []
    return list
      .map((e) => ({ name: cleanName(e?.name), data: sanitizeHeroData(e?.data) }))
      .filter((e) => e.name)
      .sort((a, b) => a.name.localeCompare(b.name, 'de'))
  } catch {
    return []
  }
}

/** @throws wenn der Browser nicht speichern kann */
function write(list) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list))
  } catch {
    throw new Error('Der Browser konnte nicht speichern (Speicher voll oder gesperrt).')
  }
}

/** Gleiche Namen innerhalb eines Sicherns werden nummeriert. */
export function uniqueNames(entries) {
  const taken = new Set()
  return entries.map((entry) => {
    const base = cleanName(entry.name) || 'Held'
    let name = base
    for (let i = 2; taken.has(name); i++) name = cleanName(`${base.slice(0, 54)} (${i})`)
    taken.add(name)
    return { ...entry, name }
  })
}

/** Speichert die Helden; ein gleichnamiger Stand wird ersetzt. */
export function saveHeroes(entries) {
  const names = new Set(entries.map((e) => e.name))
  write([...readSavedHeroes().filter((e) => !names.has(e.name)), ...entries])
}

export function deleteSavedHeroes(names) {
  write(readSavedHeroes().filter((e) => !names.includes(e.name)))
}

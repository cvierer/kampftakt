/**
 * Eigene Kämpfer-Vorlagen im Browserspeicher dieses Geräts.
 */
import { cleanName } from './dataFile.js'
import { sanitizeHeroData, templateDataFromHero } from './heroData.js'

const STORAGE_KEY = 'kampftakt.ownTemplates'

/** @returns {{ name: string, data: Record<string, unknown> }[]} */
export function readOwnTemplates() {
  try {
    const list = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]')
    if (!Array.isArray(list)) return []
    return list
      .map((e) => ({ name: cleanName(e?.name), data: sanitizeHeroData(e?.data) }))
      .filter((e) => e.name)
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

export function findOwnTemplate(name) {
  return readOwnTemplates().find((t) => t.name === name) ?? null
}

/** Speichert oder ersetzt die Vorlage gleichen Namens. */
export function saveOwnTemplate(name, meta) {
  const clean = cleanName(name)
  if (!clean) throw new Error('Bitte einen Namen eingeben.')
  const entry = { name: clean, data: templateDataFromHero(meta) }
  write([...readOwnTemplates().filter((t) => t.name !== clean), entry])
  return clean
}

export function deleteOwnTemplate(name) {
  write(readOwnTemplates().filter((t) => t.name !== name))
}

function freeName(name, taken) {
  for (let i = 2; ; i++) {
    const next = cleanName(`${name.slice(0, 54)} (${i})`)
    if (!taken.has(next)) return next
  }
}

/**
 * @param {{ name: string, data: Record<string, unknown> }[]} entries
 * @param {'replace' | 'keep' | 'skip'} onConflict
 * @returns {number} Anzahl übernommener Vorlagen
 */
export function importOwnTemplates(entries, onConflict) {
  const byName = new Map(readOwnTemplates().map((t) => [t.name, t]))
  let count = 0
  for (const entry of entries) {
    let { name } = entry
    if (byName.has(name)) {
      if (onConflict === 'skip') continue
      if (onConflict === 'keep') name = freeName(name, byName)
    }
    byName.set(name, { name, data: templateDataFromHero(entry.data) })
    count++
  }
  write([...byName.values()])
  return count
}

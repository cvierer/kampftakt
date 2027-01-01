/**
 * Das Hintergrundskript hat keine Oberfläche. Hängt es (auch nur nachgeladen)
 * an der Kampfliste oder am Heldenblock, bricht es im Build in Owlbear ab —
 * die übrigen Tests merken das nicht, weil sie den Quellcode laden.
 */
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const SRC = dirname(fileURLToPath(import.meta.url))
const IMPORT = /(?:from\s*|import\s*\(\s*|^import\s+)['"](\.[^'"]+\.js)['"]/gm

function importGraph(entry) {
  const seen = new Set()
  const queue = [resolve(SRC, entry)]
  while (queue.length > 0) {
    const file = queue.pop()
    if (seen.has(file) || !existsSync(file)) continue
    seen.add(file)
    for (const match of readFileSync(file, 'utf8').matchAll(IMPORT)) {
      queue.push(join(dirname(file), match[1]))
    }
  }
  return [...seen].map((f) => relative(SRC, f))
}

describe('Hintergrundskript', () => {
  it('hängt weder an der Kampfliste noch am Heldenblock', () => {
    const graph = importGraph('background.js')
    expect(graph).toContain('modZoneSync.js')
    for (const ui of ['main.js', 'initiativeList.js', 'iniModMeta.js']) {
      expect(graph).not.toContain(ui)
    }
  })
})

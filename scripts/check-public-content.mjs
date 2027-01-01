/**
 * Prüft vor dem Push Dateinamen, Inhalte und Commit-Texte gegen die lokale
 * Sperrliste `.local/sperrliste.txt`. Ohne Liste schlägt die Prüfung fehl.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'

const LIST = '.local/sperrliste.txt'
const SKIP = /\.(woff2?|png|jpe?g|ico)$/

if (!existsSync(LIST)) {
  console.error(`Prüfung nicht möglich: ${LIST} fehlt.`)
  process.exit(1)
}

const patterns = readFileSync(LIST, 'utf8')
  .split(/\r?\n/)
  .filter((line) => line.trim() && !line.startsWith('#'))
  .map((line) => new RegExp(line, 'i'))

const git = (...args) =>
  execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })

const hits = []
function check(where, text) {
  text.split(/\r?\n/).forEach((line, i) => {
    const pattern = patterns.find((p) => p.test(line))
    if (pattern) hits.push(`${where}:${i + 1}  [${pattern.source}]`)
  })
}

for (const file of git('ls-files', '--cached', '--others', '--exclude-standard', '-z').split('\0')) {
  if (!file || !existsSync(file)) continue
  check(`Dateiname ${file}`, file)
  if (!SKIP.test(file)) check(file, readFileSync(file, 'utf8'))
}
// Commit-Texte samt Autor: beim Push alle, die dort ankommen würden.
const range = process.argv[2] || 'HEAD'
check('Commit', git('log', range, '--format=%an <%ae> %cn <%ce>%n%B'))

if (hits.length) {
  console.error(`Gesperrte Inhalte gefunden (${hits.length}):`)
  console.error(hits.slice(0, 40).join('\n'))
  process.exit(1)
}
console.log('Prüfung öffentlicher Inhalte: keine Treffer.')

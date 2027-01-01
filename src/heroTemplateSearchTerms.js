/**
 * Suchbegriffe und Anzeigenamen der Kämpfer-Vorlagen.
 *
 * Vorlagennamen bleiben intern ohne Umlaute (gespeicherte Werte, „Zuletzt“).
 */

/** Namensbestandteil → Schreibweise in der Anzeige. */
const UMLAUT_PARTS = Object.fromEntries(
  (
    'Buerger:Bürger Schlaeger:Schläger Raeuber:Räuber Raeuberhauptmann:Räuberhauptmann ' +
    'Milizionaer:Milizionär Schuetze:Schütze Soeldner:Söldner Leibwaechter:Leibwächter ' +
    'Jaeger:Jäger Kraeuterkundiger:Kräuterkundiger Baer:Bär Grosses:Großes Daemon:Dämon'
  )
    .split(' ')
    .map((pair) => pair.split(':'))
)

/** @param {string} name */
export function templateLabel(name) {
  return name
    .split('_')
    .map((part) => UMLAUT_PARTS[part] ?? part)
    .join('_')
}

/** Suchbegriff → Vorlagen. */
export const TEMPLATE_SEARCH_TERMS = Object.freeze({
  katze: 'Hauskatze Grosses_Raubtier',
  raubkatze: 'Grosses_Raubtier',
  hund: 'Wachhund',
  vogel: 'Raubvogel',
  schlange: 'Giftschlange',
  spinne: 'Riesenspinne',
  drache: 'Drachenwesen',
  untot: 'Skelett Untoter Ghul Mumie Vampir',
  zombie: 'Untoter',
  wache: 'Wache Wachmeister Leibwaechter',
  soldat: 'Soldat Veteran Soeldner Milizionaer Hauptmann',
  bandit: 'Raeuber Raeuberhauptmann',
  zauberer: 'Zauberlehrling Kampfzauberer',
  magier: 'Zauberlehrling Kampfzauberer',
})

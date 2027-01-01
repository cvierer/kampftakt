/**
 * Bedienelemente für Distanzkreise und Reichweiten-Profile, gemeinsam für das
 * SL- und das Spielerfenster. Werte sind die Zeichenketten aus
 * `SHARED_HERO_SETTINGS` (distRings, distOwnSchritt, distProfiles).
 */
import { askYesNo } from './confirmDialog.js'
import { el } from './dom.js'
import {
  CUSTOM_DIST_MAX_BANDS,
  CUSTOM_DIST_MAX_PROFILES,
  CUSTOM_DIST_MAX_SCHRITT,
  customDistRingColor,
  DEFAULT_BAND_LABELS,
  HERO_CUSTOM_DIST,
  serializeDistProfiles,
} from './heroCustomDist.js'
import { HERO_DIST_CLASS_X_SCHRITT, readHeroDistClassXSchritt } from './heroDistClassX.js'
import { HERO_DIST_RING_VISIBLE, readDistRingVisible } from './heroDistRingPrefs.js'

const RINGS = [
  ['m1', '1 Akt. Bewegen'],
  ['m2', '2 Akt. Bewegen'],
  ['sp', 'Sprint'],
  ['X', 'Benutzerdefinierte Distanz'],
]

const input = (className, attrs) =>
  el('input', {
    type: 'text',
    class: `init-row-extra-input ${className}`,
    attrs: { autocomplete: 'off', spellcheck: 'false', ...attrs },
  })

const check = (text, attrs) => {
  const cb = el('input', { type: 'checkbox', attrs })
  const label = el(
    'label',
    { class: 'kampf-settings-checkbox-label' },
    cb,
    el('span', {}, text)
  )
  return { cb, label }
}

const button = (className, text, onClick, attrs = {}) =>
  el('button', { type: 'button', class: `btn ${className}`, onClick, attrs }, text)

/**
 * @param {HTMLElement} host
 * @param {(values: { distRings: string, distOwnSchritt: string, distProfiles: string }) => void} onChange
 * @param {{ advanced?: boolean }} [options] SL: zusätzliche Stufen und eigene Namen
 */
export function mountDistSettingsUi(host, onChange, { advanced = false } = {}) {
  let profiles = JSON.parse(serializeDistProfiles(undefined))
  let disabled = false
  /** @type {Set<number>} */
  const naming = new Set()

  const ringBoxes = {}
  const ringList = el('div', { class: 'kampf-hero-dist-ring__grid' })
  const ownInput = input('kampf-dist-own__input', {
    inputmode: 'numeric',
    maxlength: '3',
    'aria-label': 'Benutzerdefinierte Distanz in Schritt',
    'data-dist-own': '',
  })
  for (const [code, text] of RINGS) {
    const { cb, label } = check(text, { 'data-dist-ring': code })
    ringBoxes[code] = cb
    cb.addEventListener('change', () => emit())
    ringList.appendChild(label)
  }
  const profileHost = el('div', {})
  host.replaceChildren(
    el(
      'div',
      { class: 'kset-group' },
      el('h3', { class: 'kset-group__title' }, 'Distanzkreise'),
      el(
        'p',
        { class: 'kampf-settings-panel__microhint' },
        'Gilt für diesen Helden, also für Spieler und Spielleitung.'
      ),
      ringList,
      el('div', { class: 'kampf-dist-own' }, ownInput, el('span', {}, 'Schritt'))
    ),
    el(
      'div',
      { class: 'kset-group' },
      el('h3', { class: 'kset-group__title' }, 'Reichweiten-Profile'),
      el(
        'p',
        { class: 'kampf-settings-panel__microhint' },
        'Werte in Schritt. Angehakte Profile erscheinen als Kreise, solange das Dist-Kästchen des Helden aktiv ist.'
      ),
      profileHost
    )
  )

  function values() {
    const prefs = Object.fromEntries(RINGS.map(([c]) => [c, ringBoxes[c].checked]))
    const own = readHeroDistClassXSchritt({
      [HERO_DIST_CLASS_X_SCHRITT]: ownInput.value.trim(),
    })
    return {
      distRings: JSON.stringify(readDistRingVisible({ [HERO_DIST_RING_VISIBLE]: prefs })),
      distOwnSchritt: String(own ?? ''),
      distProfiles: serializeDistProfiles(profiles),
    }
  }

  function emit() {
    onChange(values())
  }

  ownInput.addEventListener('input', emit)

  function renderProfile(profile, p) {
    const bandCount = Math.max(DEFAULT_BAND_LABELS.length, profile.bands.length)
    while (profile.bands.length < bandCount) {
      const label = DEFAULT_BAND_LABELS[profile.bands.length] ?? ''
      profile.bands.push({ label, schritt: null })
    }
    const shown = el('input', {
      type: 'checkbox',
      title: 'Auf der Karte anzeigen',
      attrs: { 'aria-label': 'Auf der Karte anzeigen', 'data-dist-shown': '' },
    })
    shown.checked = profile.enabled
    shown.disabled = disabled
    shown.addEventListener('change', () => {
      profile.enabled = shown.checked
      emit()
    })
    const dot = el('span', { class: 'kampf-dist-profile__dot' })
    dot.style.background = customDistRingColor(p, 1, bandCount)
    const name = input('kampf-dist-profile__name', {
      maxlength: '48',
      'aria-label': 'Profilname',
    })
    name.value = profile.name
    name.disabled = disabled
    name.addEventListener('input', () => {
      profile.name = name.value
      emit()
    })
    const remove = button(
      'kampf-dist-profile__remove',
      '×',
      async () => {
        if (!(await askYesNo(`Profil „${profile.name}“ löschen?`))) return
        profiles.splice(p, 1)
        naming.clear()
        render()
        emit()
      },
      { 'aria-label': 'Profil löschen', 'data-dist-remove': '' }
    )
    remove.disabled = disabled

    const bands = el('div', { class: 'kampf-dist-profile__bands' })
    profile.bands.forEach((band, b) => {
      let title = el('span', {}, band.label || `Stufe ${b + 1}`)
      if (naming.has(p)) {
        title = input('kampf-dist-profile__label', { maxlength: '32' })
        title.value = band.label
        title.disabled = disabled
        title.addEventListener('input', () => {
          band.label = title.value
          emit()
        })
      }
      const schritt = input('kampf-dist-profile__schritt', {
        inputmode: 'numeric',
        maxlength: String(String(CUSTOM_DIST_MAX_SCHRITT).length),
        'data-dist-band': String(b),
      })
      schritt.value = band.schritt == null ? '' : String(band.schritt)
      schritt.disabled = disabled
      schritt.addEventListener('input', () => {
        band.schritt = schritt.value.trim() || null
        emit()
      })
      bands.appendChild(el('label', {}, title, schritt))
    })

    const node = el(
      'div',
      { class: 'kampf-dist-profile' },
      el('div', { class: 'kampf-dist-profile__head' }, shown, dot, name, remove),
      bands
    )
    if (!advanced) return node
    const add = button('', '+ Stufe', () => {
      profile.bands.push({ label: '', schritt: null })
      naming.add(p)
      render()
    })
    add.disabled = disabled || profile.bands.length >= CUSTOM_DIST_MAX_BANDS
    const rename = button('', naming.has(p) ? 'Namen fertig' : 'Namen ändern', () => {
      if (naming.has(p)) naming.delete(p)
      else naming.add(p)
      render()
    })
    rename.disabled = disabled
    node.appendChild(el('div', { class: 'kampf-dist-profile__actions' }, add, rename))
    return node
  }

  function nextProfileName() {
    const taken = new Set(profiles.map((profile) => profile.name))
    let name = 'Fernkampf'
    for (let n = 2; taken.has(name); n++) name = `Fernkampf ${n}`
    return name
  }

  function render() {
    const add = button(
      '',
      '+ Fernkampf',
      () => {
        profiles.push({ enabled: true, name: nextProfileName(), bands: [] })
        render()
        emit()
      },
      { 'data-dist-add': '' }
    )
    add.disabled = disabled || profiles.length >= CUSTOM_DIST_MAX_PROFILES
    profileHost.replaceChildren(
      ...profiles.map(renderProfile),
      el('div', { class: 'kampf-dist-profile__actions' }, add)
    )
  }

  return {
    /** Baut nur neu auf, wenn sich Werte oder Sperre geändert haben. */
    set(next, nextDisabled = false) {
      const current = values()
      const changed = Object.keys(current).some((k) => current[k] !== next[k])
      if (!changed && disabled === nextDisabled && profileHost.childElementCount) return
      disabled = nextDisabled
      const prefs = JSON.parse(next.distRings)
      for (const [code] of RINGS) {
        ringBoxes[code].checked = Boolean(prefs[code])
        ringBoxes[code].disabled = disabled
      }
      if (current.distOwnSchritt !== next.distOwnSchritt) {
        ownInput.value = next.distOwnSchritt
      }
      ownInput.disabled = disabled
      if (current.distProfiles !== next.distProfiles) {
        profiles = JSON.parse(next.distProfiles)
      }
      render()
    },
    /** Beim Öffnen: Stand des vorigen Helden verwerfen. */
    reset() {
      naming.clear()
      ownInput.value = ''
      profiles = JSON.parse(serializeDistProfiles(undefined))
      profileHost.replaceChildren()
    },
  }
}

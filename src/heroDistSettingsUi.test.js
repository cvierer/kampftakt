// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'

const confirm = vi.hoisted(() => vi.fn(async () => true))
vi.mock('./confirmDialog.js', () => ({ askYesNo: confirm }))

import { mountDistSettingsUi } from './heroDistSettingsUi.js'
import { SHARED_HERO_SETTINGS, readSharedHeroValues } from './heroSharedSettings.js'
import { readHeroDistProfiles } from './heroCustomDist.js'

const bow = { enabled: true, name: 'Bogen', bands: [{ label: 'Nah', schritt: 5 }] }

function mount(meta = {}, disabled = false, options) {
  const host = document.createElement('div')
  const onChange = vi.fn()
  const ui = mountDistSettingsUi(host, onChange, options)
  ui.set(readSharedHeroValues(meta), disabled)
  const q = (s) => host.querySelector(s)
  const type = (node, value) => {
    node.value = value
    node.dispatchEvent(new Event('input'))
  }
  const last = () => onChange.mock.calls.at(-1)[0]
  return { host, ui, onChange, q, type, last }
}

describe('Distanzkreise', () => {
  it('bietet nur Bewegen, Sprint und die eigene Distanz an', () => {
    const { host } = mount()
    expect(
      [...host.querySelectorAll('[data-dist-ring]')].map((n) => n.dataset.distRing)
    ).toEqual(['m1', 'm2', 'sp', 'X'])
  })

  it('übernimmt den alten (X)-Wert als eigene Distanz', () => {
    const { q } = mount({ heroDistClassXSchritt: '12', heroDistRingVisible: { X: true } })
    expect(q('[data-dist-own]').value).toBe('12')
    expect(q('[data-dist-ring="X"]').checked).toBe(true)
  })

  it('meldet die eingegebene Distanz', () => {
    const { q, type, last } = mount()
    type(q('[data-dist-own]'), '30')
    expect(last().distOwnSchritt).toBe('30')
  })
})

describe('Reichweiten-Profile', () => {
  it('zeigt ohne Aufklappen fünf Felder je Profil', () => {
    const { host, q, type, last, onChange } = mount({ heroCustomDist: [bow] })
    const fields = host.querySelectorAll('[data-dist-band]')
    expect(fields).toHaveLength(5)
    expect(q('[data-dist-shown]').checked).toBe(true)
    expect(onChange).not.toHaveBeenCalled()
    type(fields[2], '25')
    const bands = JSON.parse(last().distProfiles)[0].bands
    expect(bands.map((b) => b.schritt)).toEqual([5, null, 25])
  })

  it('hat nur „+ Fernkampf“ und vergibt freie Namen', () => {
    const { host, q } = mount({ heroCustomDist: [{ ...bow, name: 'Fernkampf' }] })
    q('[data-dist-add]').click()
    const names = [...host.querySelectorAll('.kampf-dist-profile__name')]
    expect(names.map((n) => n.value)).toEqual(['Fernkampf', 'Fernkampf 2'])
    expect(host.textContent).not.toContain('+ Zauber')
    expect(host.textContent).not.toContain('+ Leer')
  })

  it.each([
    [false, false],
    [true, true],
  ])('Stufen und Namen nur für die SL (%s)', (advanced, shown) => {
    const { host } = mount({ heroCustomDist: [bow] }, false, { advanced })
    expect(host.textContent.includes('+ Stufe')).toBe(shown)
    expect(host.textContent.includes('Namen ändern')).toBe(shown)
  })

  it.each([
    [true, 1],
    [false, 2],
  ])('Löschen mit Rückfrage (%s)', async (answer, left) => {
    confirm.mockResolvedValueOnce(answer)
    const { host, q } = mount({ heroCustomDist: [bow, { ...bow, name: 'Zauber' }] })
    q('[data-dist-remove]').click()
    await Promise.resolve()
    expect(host.querySelectorAll('.kampf-dist-profile')).toHaveLength(left)
  })

  it('gesperrt: keine Eingabe möglich', () => {
    const { host, q } = mount({ heroCustomDist: [bow] }, true)
    for (const node of host.querySelectorAll('input')) expect(node.disabled).toBe(true)
  })
})

describe('alter Sammelschalter', () => {
  const meta = () => ({ heroCustomDist: [bow], heroDistRingVisible: { custom: false } })

  it('war er aus, bleiben die Profile ausgeblendet', () => {
    expect(readHeroDistProfiles(meta())[0].enabled).toBe(false)
    const m = meta()
    SHARED_HERO_SETTINGS.distRings.write(m, SHARED_HERO_SETTINGS.distRings.read(m))
    expect(readHeroDistProfiles(m)[0].enabled).toBe(false)
  })

  it('neu angehakte Profile werden danach angezeigt', () => {
    const m = meta()
    SHARED_HERO_SETTINGS.distProfiles.write(m, JSON.stringify([bow]))
    expect(readHeroDistProfiles(m)[0].enabled).toBe(true)
  })
})

describe('Profile ohne Werte', () => {
  const empty = { enabled: true, name: 'Fernkampf 3', bands: [{ label: '', schritt: null }] }

  it('werden nicht angezeigt', () => {
    const { host } = mount({ heroCustomDist: [empty, bow] })
    const names = [...host.querySelectorAll('.kampf-dist-profile__name')]
    expect(names.map((n) => n.value)).toEqual(['Bogen'])
  })

  it('ein neues leeres Profil bleibt zum Ausfüllen sichtbar, wird aber nicht gemeldet', () => {
    const { host, q, last } = mount()
    q('[data-dist-add]').click()
    expect(host.querySelectorAll('.kampf-dist-profile')).toHaveLength(1)
    expect(last().distProfiles).toBe('[]')
  })

  it('auch das letzte Profil lässt sich löschen', async () => {
    const { host, q, last } = mount({ heroCustomDist: [bow] })
    q('[data-dist-remove]').click()
    await Promise.resolve()
    expect(host.querySelectorAll('.kampf-dist-profile')).toHaveLength(0)
    expect(last().distProfiles).toBe('[]')
  })
})

// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { applyTemplateToMeta } from './heroTemplateApply.js'
import { HERO_TEMPLATES } from './heroTemplates.js'
import { mountHeroExpandBlock } from './iniModMeta.js'

const apply = (m, name, fresh = true) => {
  const template = HERO_TEMPLATES.find((t) => t.name === name)
  applyTemplateToMeta(m, template, { fresh, w6: 3 })
  return m
}

const mount = (meta) => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  mountHeroExpandBlock(container, { itemId: 'e', meta, canEdit: true, displayName: 'Held' })
  const rail = (kind) => container.querySelector(`.init-hero-ex__energy-rail-root--${kind}`)
  const shown = (kind) => Boolean(rail(kind)) && rail(kind).style.visibility !== 'hidden'
  const result = { ae: shown('ae'), ke: shown('ke') }
  container.remove()
  return result
}

describe('AE-/KE-Kästchen nach Vorlage', () => {
  it('blendet beide ohne AE und KE in der Vorlage aus', () => {
    expect(mount(apply({}, 'Raeuber'))).toEqual({ ae: false, ke: false })
  })

  it('zeigt KE bei Priestern, AE nicht', () => {
    expect(mount(apply({}, 'Priester'))).toEqual({ ae: false, ke: true })
  })

  it('zeigt AE bei Vorlagen mit AE, auch wenn sie verbraucht ist', () => {
    const template = HERO_TEMPLATES.find((t) => Number(t.values.ae) > 0)
    const m = apply({}, template.name)
    expect(mount(m).ae).toBe(true)
    expect(mount({ ...m, heroExAe: '0' }).ae).toBe(true)
  })

  it('behält AE ohne Vorlage sowie bei selbst eingetragenem Wert', () => {
    expect(mount({}).ae).toBe(true)
    expect(mount({ ...apply({}, 'Raeuber'), heroExAe: '12' }).ae).toBe(true)
  })

  it('räumt KE auch ab, wenn nicht als frischer Kämpfer angewendet', () => {
    const m = apply(apply({}, 'Priester'), 'Raeuber', false)
    expect(m.heroExKe).toBeUndefined()
    expect(mount(m)).toEqual({ ae: false, ke: false })
  })
})

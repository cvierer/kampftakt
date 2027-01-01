// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { clampVitalToMax } from './heroExpandGauges.js'
import { mountHeroExpandBlock } from './iniModMeta.js'

describe('clampVitalToMax', () => {
  it('begrenzt nur Werte über dem Maximum', () => {
    expect(clampVitalToMax('35', '30')).toBe('30')
    expect(clampVitalToMax('30', '30')).toBeNull()
    expect(clampVitalToMax('-4', '30')).toBeNull()
    expect(clampVitalToMax('35', '')).toBeNull()
  })

  it('lässt den Mod-Anteil über das Maximum hinaus zu', () => {
    expect(clampVitalToMax('33', '30', 3)).toBeNull()
    expect(clampVitalToMax('40', '30', 3)).toBe('33')
  })
})

describe('Maximum im Heldenblock', () => {
  const mount = (itemId) => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    mountHeroExpandBlock(container, {
      itemId,
      meta: {
        heroExLe: '30',
        heroExLeMax: '30',
        heroExAe: '10',
        heroExAeMax: '10',
        heroExExtraField: 'ke',
        heroExKe: '6',
        heroExKeMax: '6',
        heroExShowAu: '1',
        heroExAu: '7',
        heroExAuMax: '7',
      },
      canEdit: true,
      displayName: 'Held',
    })
    return (suffix) => container.querySelector('#hero-ex-' + itemId + '-' + suffix)
  }
  const type = (inp, value, event = 'input') => {
    inp.value = value
    inp.dispatchEvent(new Event(event, { bubbles: true }))
  }

  it('begrenzt Eingaben in LE, AE, KE und AU', () => {
    const field = mount('max-1')
    for (const [suffix, max] of [['le', '30'], ['ae', '10'], ['extra', '6'], ['au', '7']]) {
      type(field(suffix), '99')
      expect(field(suffix).value).toBe(max)
    }
  })

  it('begrenzt auch den Plus-Knopf', () => {
    const field = mount('max-2')
    field('le')
      .closest('.init-hero-ex__le-threshold__box')
      .querySelector('.init-hero-ex__vital-nudge__btn--plus')
      .click()
    expect(field('le').value).toBe('30')
  })

  it('kappt erst, wenn das neue Maximum fertig eingegeben ist', () => {
    const field = mount('max-3')
    type(field('lemax'), '2')
    expect(field('le').value).toBe('30')
    type(field('lemax'), '25', 'change')
    expect(field('le').value).toBe('25')
  })
})

// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { HERO_EXPAND_BODY_SYNC } from './heroExMetaKeys.js'
import { mountHeroExpandBlock } from './iniModMeta.js'
import { balanceIniInMeta } from './iniPending.js'

// Smoke-/Regressions-Wächter: stellt sicher, dass der Heldenblock in einem
// DOM mountet, die erwartete Grundstruktur erzeugt und dabei nicht wirft.
// Verhaltensdetails werden bewusst NICHT geprüft (kein Pixel-Layout); Zweck ist
// ein schnelles Sicherheitsnetz für die spätere Zerlegung von mountHeroExpandBlock.

function makeMeta(overrides = {}) {
  return {
    heroExAt: '12',
    heroExPa: '10',
    heroExLe: '30',
    heroExLeMax: '30',
    heroExKo: '14',
    heroExWs: '7',
    heroExMu: '13',
    heroExGs: '8',
    ...overrides,
  }
}

afterEach(() => {
  document.body.innerHTML = ''
  vi.restoreAllMocks()
})

describe('mountHeroExpandBlock (smoke)', () => {
  it('mountet im Viewer-Modus ohne Fehler und erzeugt die Wurzel', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)

    expect(() =>
      mountHeroExpandBlock(container, {
        itemId: 'item-1',
        meta: makeMeta(),
        canEdit: false,
        displayName: 'Held',
      })
    ).not.toThrow()

    expect(container.querySelector('.init-hero-ex')).not.toBeNull()
  })

  it('mountet im Edit-Modus ohne Fehler und erzeugt Eingabefelder', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)

    expect(() =>
      mountHeroExpandBlock(container, {
        itemId: 'item-2',
        meta: makeMeta(),
        canEdit: true,
        displayName: 'Held',
      })
    ).not.toThrow()

    expect(container.querySelector('.init-hero-ex')).not.toBeNull()
    expect(container.querySelectorAll('input').length).toBeGreaterThan(0)
  })

  it('zeigt den INI-Ausgleich nach dem Klick im offenen Block', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const meta = makeMeta({
      initiative: '10',
      heroExIb: '10',
      heroExBe: '0',
      heroExW6: '5',
    })
    mountHeroExpandBlock(container, { itemId: 'item-4', meta, canEdit: true })

    const balanced = structuredClone(meta)
    balanceIniInMeta(balanced, { round: 1, navIni: Number.POSITIVE_INFINITY })

    expect(container[HERO_EXPAND_BODY_SYNC](balanced, true)).toBe(true)
    const strip = container.querySelector('.init-hero-ex__mods-strip')
    expect(strip.textContent).toContain('INI-Ausgleich')
    /* IB zeigt Mods immer eingerechnet: 10 − 5. */
    expect(container.querySelector('input[title^="Ini-Basis"]').value).toBe('5')
  })

  it('markiert unlesbare INI-Eingaben schon beim Tippen', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const meta = makeMeta({ heroExIb: '12abc', heroExBe: '0', heroExW6: '4' })
    mountHeroExpandBlock(container, { itemId: 'item-5', meta, canEdit: true })

    const ib = container.querySelector('input[title^="IB:"]')
    expect(ib.classList.contains('init-hero-ex__micro--invalid')).toBe(true)
    ib.value = '12'
    ib.dispatchEvent(new Event('input'))
    expect(ib.classList.contains('init-hero-ex__micro--invalid')).toBe(false)
    expect(ib.title.startsWith('Ini-Basis')).toBe(true)
  })

  it('ist robust gegen leere Meta', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    expect(() =>
      mountHeroExpandBlock(container, {
        itemId: 'item-3',
        meta: {},
        canEdit: true,
      })
    ).not.toThrow()
  })
})

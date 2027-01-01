// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'

vi.mock('@owlbear-rodeo/sdk', () => ({
  default: { isAvailable: false },
  isImage: () => false,
  isLabel: () => false,
}))

import { HERO_EX_AE, HERO_EX_SHOW_AE, HERO_EX_TEMPLATE } from './heroExMetaKeys.js'
import { buildHeroSettingsPanelHtml } from './heroSettingsPanelDom.js'
import { readHeroExpandSnapshot } from './heroSnapshot.js'
import { applyTemplateToMeta } from './heroTemplateApply.js'
import { HERO_TEMPLATES } from './heroTemplates.js'

const noAe = HERO_TEMPLATES.find((t) => ['', '0'].includes(t.values.ae))

describe('AE anzeigen', () => {
  it('ohne eigene Wahl entscheidet weiter die Vorlage', () => {
    expect(readHeroExpandSnapshot({}).showAe).toBe(true)
    expect(readHeroExpandSnapshot({ [HERO_EX_TEMPLATE]: noAe.name }).showAe).toBe(false)
  })

  it('die eigene Wahl geht vor und behält den Wert', () => {
    const off = readHeroExpandSnapshot({ [HERO_EX_SHOW_AE]: '0', [HERO_EX_AE]: '30' })
    expect(off.showAe).toBe(false)
    expect(off.ae).toBe('30')
    expect(
      readHeroExpandSnapshot({ [HERO_EX_TEMPLATE]: noAe.name, [HERO_EX_SHOW_AE]: '1' })
        .showAe
    ).toBe(true)
  })

  it('eine neu geladene Vorlage setzt auf Automatik zurück', () => {
    const meta = { [HERO_EX_SHOW_AE]: '1' }
    applyTemplateToMeta(meta, noAe, { fresh: true, w6: 1 })
    expect(meta[HERO_EX_SHOW_AE]).toBeUndefined()
  })

  it('steht unter AU, mit ausgeschriebenen Begriffen', () => {
    const host = document.createElement('div')
    host.innerHTML = buildHeroSettingsPanelHtml()
    const labels = [
      ...host.querySelectorAll(
        '[data-kampf-hero-show-fk], [data-kampf-hero-show-au], [data-kampf-hero-show-ae]'
      ),
    ].map((input) => input.parentElement.textContent.trim())
    expect(labels).toEqual([
      'FK — Fernkampf anzeigen',
      'AU — Ausdauer anzeigen',
      'AE — Zauberenergie anzeigen',
    ])
  })
})

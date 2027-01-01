// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildHeroSettingsPanelHtml } from './heroSettingsPanelDom.js'
import { cloneDefaultWappenDefs, cloneVierbeinerWappenDefs } from './wappenDefs.js'
import { mountWappenEditor } from './wappenEditor.js'

const mount = (opts = {}) => {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const editor = mountWappenEditor(host, {
    initial: cloneDefaultWappenDefs(),
    maxSlots: 9,
    ...opts,
  })
  return { host, editor }
}
const byText = (host, text) =>
  [...host.querySelectorAll('button')].find((b) => b.textContent === text)
const heads = (host) => [...host.querySelectorAll('.kampf-zone__head')]
const change = (node, value) => {
  node.value = value
  node.dispatchEvent(new Event('change', { bubbles: true }))
}

afterEach(() => {
  document.body.innerHTML = ''
})

describe('Zonen-Editor', () => {
  it('zeigt W20-Leiste und je Zone eine Zeile, immer nur eine offen', () => {
    const { host } = mount()
    expect(host.querySelectorAll('.kampf-zone-bar__cell')).toHaveLength(20)
    expect(heads(host)).toHaveLength(8)
    expect(host.querySelectorAll('.kampf-zone-detail')).toHaveLength(0)
    heads(host)[0].click()
    heads(host)[1].click()
    expect(host.querySelectorAll('.kampf-zone-detail')).toHaveLength(1)
    expect(host.querySelector('.kampf-zone-detail input').value).toBe('Brust')
  })

  it('lässt die Werte beim bloßen Ansehen unverändert', () => {
    const { host, editor } = mount()
    const before = editor.getValue()
    heads(host)[0].click()
    expect(editor.getValue()).toEqual(before)
  })

  it('öffnet die Zone über die W20-Leiste', () => {
    const { host } = mount()
    host.querySelectorAll('.kampf-zone-bar__cell')[19].click()
    expect(host.querySelector('.kampf-zone-detail input').value).toBe('Kopf')
  })

  it('nennt fehlende und doppelte Würfe im Klartext', () => {
    const onValidityChange = vi.fn()
    const { host, editor } = mount({ onValidityChange })
    heads(host)[0].click()
    change(host.querySelector('[aria-label="W20 von"]'), '20')
    expect(editor.isValid()).toBe(false)
    expect(onValidityChange).toHaveBeenLastCalledWith(false, 'W20 19 trifft keine Zone.')
    change(host.querySelector('[aria-label="W20 von"]'), '17')
    expect(onValidityChange).toHaveBeenLastCalledWith(false, 'W20 17 und 18 sind doppelt vergeben.')
    expect(host.querySelectorAll('.kampf-zone-bar__cell--error')).toHaveLength(2)
  })

  it('fügt eine Zone hinzu, schaltet sie aus und beginnt neu', () => {
    const { host, editor } = mount({
      templates: [{ key: 'v', label: 'Vierbeiner', build: cloneVierbeinerWappenDefs }],
    })
    byText(host, '+ Zone hinzufügen').click()
    expect(heads(host)).toHaveLength(9)
    byText(host, 'Zone ausschalten').click()
    expect(editor.getValue().filter((d) => d.active)).toHaveLength(8)
    byText(host, 'Vierbeiner').click()
    expect(editor.getValue().filter((d) => d.active)).toHaveLength(4)
    expect(editor.isValid()).toBe(true)
  })

  it('nur zum Nachsehen: keine Änderungsknöpfe, Felder gesperrt', () => {
    const { host } = mount({ readOnly: true })
    heads(host)[0].click()
    expect(byText(host, '+ Zone hinzufügen')).toBeUndefined()
    expect(byText(host, '+ Wirkung hinzufügen')).toBeUndefined()
    expect([...host.querySelectorAll('input, select, textarea')].every((n) => n.disabled)).toBe(true)
  })

  it('Zusatzzone: sofort offen und entfernbar', () => {
    const onRemove = vi.fn()
    const { host } = mount({ onlySlot9: true, initial: null, onRemove })
    expect(host.querySelector('.kampf-zone-detail')).not.toBeNull()
    byText(host, 'Zusatzzone entfernen').click()
    expect(onRemove).toHaveBeenCalled()
  })
})

describe('Helden-Einstellungen: Seiten', () => {
  it('trennt Zonen von LE & Tod', () => {
    const panel = document.createElement('div')
    panel.innerHTML = buildHeroSettingsPanelHtml()
    const page = (id) => panel.querySelector(`[data-kset-page="${id}"]`)
    expect(page('wunden').querySelectorAll('input[name="kampf-hero-wappen-source"]')).toHaveLength(3)
    expect(page('wunden').querySelector('[data-kampf-hero-slot9-add]')).not.toBeNull()
    expect(page('zustand').querySelectorAll('input[name="kampf-hero-death-mode"]')).toHaveLength(3)
    expect(page('zustand').querySelector('#kampf-hero-unfaehig-fixed-fields')).not.toBeNull()
    expect(page('aktionen').querySelector('#kampf-hero-settings-apkr')).not.toBeNull()
    expect(page('erweitert')).toBeNull()
    expect(panel.querySelector('[data-kampf-hero-save-problem]')).not.toBeNull()
  })
})

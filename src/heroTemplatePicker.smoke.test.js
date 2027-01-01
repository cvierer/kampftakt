// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'

const { applyHeroTemplate, undo } = vi.hoisted(() => {
  const undo = vi.fn(async () => {})
  return { undo, applyHeroTemplate: vi.fn(async () => ({ count: 2, undo })) }
})

vi.mock('./heroTemplateApply.js', () => ({ applyHeroTemplate }))
vi.mock('@owlbear-rodeo/sdk', () => ({
  default: {},
  isImage: () => false,
  isLabel: () => false,
}))

const { openTemplateDialog } = await import('./heroTemplatePicker.js')
const { TRACKER_ITEM_META_KEY } = await import('./participants.js')

const token = (id, createdUserId = 'gm', metadata = {}) => ({
  id,
  name: 'Wolf',
  createdUserId,
  metadata,
})
const option = () => document.querySelector('.kampf-tpl__list [data-template="Wolf"]')
const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

afterEach(() => {
  document.body.innerHTML = ''
  localStorage.clear()
  vi.clearAllMocks()
})

describe('Zonen-Editor', () => {
  it('akzeptiert die 9-Zonen-Liste des Echsenkriegers', async () => {
    const { mountWappenEditor } = await import('./wappenEditor.js')
    const { templateZoneSetup } = await import('./heroTemplates.js')
    const editor = mountWappenEditor(document.createElement('div'), {
      initial: templateZoneSetup('echse').override,
      maxSlots: 9,
    })
    expect(editor.isValid()).toBe(true)
    editor.destroy()
  })
})

const doubleClick = (node) => node.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))

describe('Vorlagen-Auswahl', () => {
  it('markiert mit einem Klick und übernimmt erst per Doppelklick', async () => {
    openTemplateDialog({ items: [token('a'), token('b')] })
    option().click()
    await flush()
    expect(applyHeroTemplate).not.toHaveBeenCalled()
    expect(option().classList.contains('is-selected')).toBe(true)
    expect(option().title).toContain('Doppelklick')
    doubleClick(option())
    await flush()
    expect(applyHeroTemplate).toHaveBeenCalledWith(['a', 'b'], 'Wolf', { fresh: true })
    expect(option().classList.contains('is-applied')).toBe(true)
    const buttons = [...document.querySelectorAll('.kampf-tpl__button')]
    buttons.find((b) => b.textContent === 'Rückgängig').click()
    await flush()
    expect(undo).toHaveBeenCalled()
    expect(option().classList.contains('is-applied')).toBe(false)
  })

  it('zeigt die gespeicherte Vorlage beim Öffnen grün an', () => {
    const meta = { [TRACKER_ITEM_META_KEY]: { heroExTemplate: 'Wolf' } }
    openTemplateDialog({ items: [token('a', 'gm', meta)] })
    const marked = document.querySelectorAll('.is-applied')
    expect([...marked].map((n) => n.dataset.template)).toEqual(['Wolf'])
  })
})

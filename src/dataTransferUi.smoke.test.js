// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'

const KEY = 'kampftakt.tracker/metadata'
let scene = []

vi.mock('@owlbear-rodeo/sdk', () => ({
  default: {
    isAvailable: false,
    scene: {
      items: {
        getItems: async (filter) =>
          structuredClone(
            Array.isArray(filter)
              ? scene.filter((i) => filter.includes(i.id))
              : scene.filter(filter)
          ),
        updateItems: async (ids, mutate) => mutate(scene.filter((i) => ids.includes(i.id))),
      },
    },
  },
  isImage: () => false,
  isLabel: () => false,
}))
vi.mock('./combatRoom.js', () => ({
  getCombat: vi.fn(() => ({ started: false, round: 1 })),
  getIniTieOrder: vi.fn(() => []),
}))
vi.mock('./editAccess.js', () => ({ isGmSync: () => true, canEditSceneItem: () => true }))
vi.mock('./heroAutoMods.js', async (original) => ({
  ...(await original()),
  refreshAutoBundlesForItem: async () => {},
}))

const { buildDataFile } = await import('./dataFile.js')
const { openMappingDialog } = await import('./heroTransfer.js')
const { buildOwnTemplateBar, ownTemplateEntries } = await import('./ownTemplateBar.js')

const click = (label) =>
  [...document.querySelectorAll('button')].find((b) => b.textContent === label).click()
const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

beforeEach(() => {
  localStorage.clear()
  document.body.innerHTML = ''
  scene = [
    { id: 't1', name: 'Alrun', layer: 'CHARACTER', metadata: { [KEY]: { heroExLeMax: '30' } } },
  ]
})

describe('Eigene Vorlagen: Leiste', () => {
  const mount = () => {
    const say = vi.fn()
    const refresh = vi.fn()
    document.body.append(
      buildOwnTemplateBar({ items: scene, selected: () => '', refresh, say })
    )
    return { say, refresh }
  }

  it('speichert aus dem Token', async () => {
    const { refresh } = mount()
    click('Aus Token speichern')
    click('Speichern')
    await settle()
    expect(ownTemplateEntries().map((t) => t.name)).toEqual(['own:Alrun'])
    expect(refresh).toHaveBeenCalled()
  })

  it('importiert eingefügten Text', () => {
    mount()
    click('Importieren')
    document.querySelector('textarea').value = buildDataFile('templates', [
      { name: '<b>X</b>', data: { heroExAt: '11' } },
    ])
    click('Eingefügten Text laden')
    expect(ownTemplateEntries()[0].name).toBe('own:<b>X</b>')
    expect(document.querySelector('b')).toBeNull()
  })
})

describe('Helden laden', () => {
  it('schreibt erst nach „Laden“ und lässt sich zurücknehmen', async () => {
    openMappingDialog([{ name: 'Alrun', data: { heroExLeMax: '40' } }], scene)
    expect(scene[0].metadata[KEY].heroExLeMax).toBe('30')
    expect(document.querySelector('select').value).toBe('t1')
    click('Laden')
    await settle()
    expect(scene[0].metadata[KEY]).toMatchObject({ heroExLeMax: '40', heroExLe: '40' })
    click('Rückgängig')
    await settle()
    expect(scene[0].metadata[KEY].heroExLeMax).toBe('30')
  })
})

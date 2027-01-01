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
const { readSavedHeroes, saveHeroes } = await import('./savedHeroes.js')
const { exportHeroes, importHeroes, openMappingDialog } = await import('./heroTransfer.js')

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

describe('Helden sichern und laden', () => {
  it('sichert je Held einen Stand im Browser', () => {
    exportHeroes(scene)
    expect(readSavedHeroes().map((e) => e.name)).toEqual(['Alrun'])
    expect(document.body.textContent).toContain('1 Held(en)')
  })

  it('w\u00e4hlt passende Helden vor und f\u00fchrt zur Zuordnung', async () => {
    saveHeroes([
      { name: 'Alrun', data: { heroExLeMax: '40' } },
      { name: 'Fremd', data: { heroExLeMax: '20' } },
    ])
    await importHeroes()
    expect([...document.querySelectorAll('input[type=checkbox]')].map((b) => b.checked)).toEqual([
      true,
      false,
    ])
    click('Ausgew\u00e4hlte laden')
    expect(document.querySelector('select').value).toBe('t1')
  })

  it('liest eingef\u00fcgten Text und zeigt Namen nur als Text', async () => {
    await importHeroes()
    document.querySelector('textarea').value = buildDataFile('heroes', [
      { name: '<b>X</b>', data: { heroExAt: '11' } },
    ])
    click('Eingef\u00fcgten Text laden')
    click('Gelesene Helden zuordnen')
    expect(document.body.textContent).toContain('<b>X</b>')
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

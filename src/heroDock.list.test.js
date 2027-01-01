// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const obr = vi.hoisted(() => {
  const unsub = () => {}
  const state = { items: [], selection: [], listeners: new Set(), writes: [] }
  return {
    state,
    default: {
      scene: {
        items: {
          getItems: vi.fn(async () => state.items),
          onChange: vi.fn(() => unsub),
          updateItems: vi.fn(async (ids) => {
            state.writes.push(...ids)
          }),
        },
      },
      player: {
        id: 'player-a',
        onChange: vi.fn((fn) => {
          state.listeners.add(fn)
          return () => state.listeners.delete(fn)
        }),
        getRole: vi.fn(async () => 'PLAYER'),
        getSelection: vi.fn(async () => state.selection),
        select: vi.fn(async () => {}),
      },
      action: {
        onOpenChange: vi.fn(() => unsub),
        isOpen: vi.fn(async () => false),
      },
      room: {
        getMetadata: vi.fn(async () => ({})),
        setMetadata: vi.fn(async () => {}),
        onMetadataChange: vi.fn(() => unsub),
      },
    },
  }
})

vi.mock('@owlbear-rodeo/sdk', () => ({
  default: obr.default,
  isImage: () => false,
  isLabel: () => false,
}))

/* Spieler: nur eigene Tokens sind bearbeitbar. */
vi.mock('./editAccess.js', async (importOriginal) => ({
  ...(await importOriginal()),
  isGmSync: () => false,
  canEditSceneItem: (item) => item?.createdUserId === 'player-a',
}))

const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const flush = () => wait(60)

let teardown

async function setup() {
  const { TRACKER_ITEM_META_KEY } = await import('./participants.js')
  const hero = (id, name, owner) => ({
    id,
    name,
    visible: true,
    createdUserId: owner,
    metadata: {
      [TRACKER_ITEM_META_KEY]: { initiative: '12', phases: { links: [] } },
    },
  })
  obr.state.items = [
    hero('own-1', 'Alrik', 'player-a'),
    hero('own-2', 'Berta', 'player-a'),
    hero('foreign', 'Fremd', 'player-b'),
  ]
  const scroll = document.createElement('div')
  scroll.className = 'initiative-list-scroll'
  const inner = document.createElement('div')
  const ul = document.createElement('ul')
  inner.appendChild(ul)
  scroll.appendChild(inner)
  document.body.appendChild(scroll)
  const { setupInitiativeList } = await import('./initiativeList.js')
  teardown = setupInitiativeList(ul)
  await flush()
  return ul
}

const dock = () => document.getElementById('kampf-hero-dock')
const title = () => dock().querySelector('.kampf-hero-dock__title').textContent
const blocks = () => document.querySelectorAll('.init-hero-ex')

async function selectOnMap(id) {
  obr.state.selection = [id]
  for (const fn of obr.state.listeners) fn({ id: 'player-a', role: 'PLAYER' })
  await flush()
}

async function clickName(ul, id) {
  ul.querySelector(`li[data-item-id="${id}"] .init-row-name`).click()
  await wait(320)
}

beforeEach(() => {
  obr.state.selection = []
  obr.state.listeners.clear()
  obr.state.writes.length = 0
})

afterEach(() => {
  teardown?.()
  document.body.innerHTML = ''
})

describe('angedockter Heldenbereich', () => {
  it('Spieler: Kartenauswahl zeigt eigene Helden, fremde nicht', async () => {
    await setup()
    await selectOnMap('own-1')
    expect(title()).toBe('Alrik')
    await selectOnMap('own-2')
    expect(title()).toBe('Berta')
    expect(blocks()).toHaveLength(1)
    await selectOnMap('foreign')
    expect(title()).toBe('Berta')
  })

  it('kurzer Klick auf den Namen öffnet den Block oben', async () => {
    const ul = await setup()
    await clickName(ul, 'own-2')
    expect(title()).toBe('Berta')
    expect(dock().querySelector('.init-hero-ex')).not.toBeNull()
    await clickName(ul, 'foreign')
    expect(title()).toBe('Berta')
  })

  it('der Pfeil neben dem Reiter klappt die Werte ein und aus', async () => {
    const ul = await setup()
    const toggle = dock().querySelector('.kampf-hero-dock__toggle')
    expect(ul.querySelector('.init-row-expand-toggle')).toBeNull()
    await clickName(ul, 'own-1')
    toggle.click()
    await flush()
    expect(title()).toBe('Alrik')
    expect(blocks()).toHaveLength(0)
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    toggle.click()
    await flush()
    expect(blocks()).toHaveLength(1)
    toggle.click()
    await clickName(ul, 'own-2')
    expect(title()).toBe('Berta')
    expect(blocks()).toHaveLength(1)
  })

  it('speichert offene Eingaben beim Heldenwechsel', async () => {
    const ul = await setup()
    await clickName(ul, 'own-1')
    const inp = dock().querySelector('#hero-ex-own-1-le')
    inp.value = '17'
    inp.dispatchEvent(new Event('input', { bubbles: true }))
    obr.state.writes.length = 0
    await clickName(ul, 'own-2')
    expect(obr.state.writes).toContain('own-1')
    expect(title()).toBe('Berta')
  })

  it('wechselt zum nächsten eigenen Helden, wenn der angezeigte die Liste verlässt', async () => {
    const ul = await setup()
    await clickName(ul, 'own-1')
    obr.state.items = obr.state.items.filter((i) => i.id !== 'own-1')
    for (const [fn] of obr.default.scene.items.onChange.mock.calls) {
      fn(obr.state.items)
    }
    await flush()
    expect(blocks()).toHaveLength(1)
    expect(title()).toBe('Berta')
  })
})

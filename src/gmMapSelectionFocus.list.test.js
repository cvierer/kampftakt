// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const obr = vi.hoisted(() => {
  const unsub = () => {}
  const items = []
  const playerListeners = new Set()
  let selection = []
  return {
    items,
    playerListeners,
    getSelection: () => selection,
    setSelection: (ids) => {
      selection = ids
    },
    default: {
      scene: {
        items: {
          getItems: vi.fn(async () => items),
          onChange: vi.fn(() => unsub),
          updateItems: vi.fn(async () => {}),
        },
      },
      player: {
        id: 'player-gm',
        onChange: vi.fn((fn) => {
          playerListeners.add(fn)
          return () => playerListeners.delete(fn)
        }),
        getRole: vi.fn(async () => 'GM'),
        getSelection: vi.fn(async () => selection),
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

vi.mock('./editAccess.js', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    isGmSync: vi.fn(() => true),
    canEditSceneItem: vi.fn(() => true),
  }
})

let rafSpy
let flushPromises

beforeEach(() => {
  obr.items.length = 0
  obr.setSelection([])
  obr.playerListeners.clear()
  rafSpy = vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((cb) => {
    cb(performance.now())
    return 0
  })
  flushPromises = async () => {
    for (let i = 0; i < 16; i++) await Promise.resolve()
  }
})

afterEach(() => {
  rafSpy?.mockRestore()
  document.body.innerHTML = ''
  vi.clearAllMocks()
})

function buildListScaffold() {
  const scroll = document.createElement('div')
  scroll.className = 'initiative-list-scroll'
  const inner = document.createElement('div')
  inner.className = 'initiative-list-scroll-inner'
  const ul = document.createElement('ul')
  ul.className = 'initiative-list'
  inner.appendChild(ul)
  scroll.appendChild(inner)
  document.body.appendChild(scroll)
  return ul
}

describe('GM-Kartenauswahl öffnet den Heldenbereich', () => {
  it('klappt die Werte des auf der Karte gewählten Helden auf', async () => {
    const { TRACKER_ITEM_META_KEY } = await import('./participants.js')
    obr.items.push(
      {
        id: 'hero-a',
        name: 'Alrik',
        visible: true,
        metadata: {
          [TRACKER_ITEM_META_KEY]: { initiative: '14', phases: { links: [] } },
        },
      },
      {
        id: 'hero-b',
        name: 'Berta',
        visible: true,
        metadata: {
          [TRACKER_ITEM_META_KEY]: { initiative: '11', phases: { links: [] } },
        },
      }
    )

    const { setupInitiativeList } = await import('./initiativeList.js')
    const ul = buildListScaffold()
    const teardown = setupInitiativeList(ul)
    await flushPromises()
    await flushPromises()
    await flushPromises()

    expect(
      ul.querySelector('li[data-item-id="hero-b"].init-row--extras-open')
    ).toBeNull()

    ul.querySelector('li[data-item-id="hero-a"] .init-row-name').click()
    await new Promise((r) => setTimeout(r, 300))
    await flushPromises()
    expect(
      ul.querySelector('li[data-item-id="hero-a"].init-row--extras-open')
    ).not.toBeNull()

    /* Liste scrollbar machen: die Kartenauswahl darf sie nicht bewegen. */
    const scrollEl = ul.closest('.initiative-list-scroll')
    Object.defineProperty(scrollEl, 'clientHeight', { value: 50 })
    Object.defineProperty(scrollEl, 'scrollHeight', { value: 1000 })
    const scrollTo = vi.fn()
    scrollEl.scrollTo = scrollTo
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
      top: 400, left: 0, width: 100, height: 40, bottom: 440, right: 100,
    })

    obr.setSelection(['hero-b'])
    for (const fn of obr.playerListeners) fn()
    await flushPromises()
    await flushPromises()

    const row = ul.querySelector('li[data-item-id="hero-b"]')
    expect(row.classList.contains('init-row--extras-open')).toBe(true)
    const rowA = ul.querySelector('li[data-item-id="hero-a"]')
    expect(rowA.classList.contains('init-row--extras-open')).toBe(false)

    const dock = document.getElementById('kampf-hero-dock')
    expect(dock.querySelector('.kampf-hero-dock__title').textContent).toBe('Berta')
    expect(dock.querySelectorAll('.init-hero-ex')).toHaveLength(1)
    expect(dock.querySelector('#hero-ex-hero-b-le')).not.toBeNull()
    expect(ul.querySelector('.init-hero-ex')).toBeNull()

    expect(scrollTo).not.toHaveBeenCalled()

    teardown()
    vi.restoreAllMocks()
  })
})

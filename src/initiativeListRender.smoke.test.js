// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Regressions-Wächter für die Render-/Wiring-Orchestrierung in setupInitiativeList
// (Etappe 5). Geprüft wird nur: mountet/rendert/teardown ohne Throw und erzeugt
// die erwartete Listen-Grundstruktur. Kein Pixel-Layout, keine Verhaltensdetails.

const obr = vi.hoisted(() => {
  const unsub = () => {}
  const items = []
  return {
    items,
    default: {
      scene: {
        items: {
          getItems: vi.fn(async () => items),
          onChange: vi.fn(() => unsub),
          updateItems: vi.fn(async () => {}),
        },
      },
      player: {
        id: 'player-1',
        onChange: vi.fn(() => unsub),
        getRole: vi.fn(async () => 'GM'),
        getSelection: vi.fn(async () => []),
        select: vi.fn(async () => {}),
      },
      action: {
        onOpenChange: vi.fn(() => unsub),
        isOpen: vi.fn(async () => false),
      },
    },
  }
})

vi.mock('@owlbear-rodeo/sdk', () => ({
  default: obr.default,
  isImage: () => false,
  isLabel: () => false,
}))

let rafSpy
let flushPromises

beforeEach(() => {
  // rAF synchron ausführen, damit der Render-Queue-Drain deterministisch läuft.
  rafSpy = vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((cb) => {
    cb(performance.now())
    return 0
  })
  flushPromises = async () => {
    for (let i = 0; i < 8; i++) await Promise.resolve()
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
  const content = document.createElement('div')
  content.className = 'initiative-list-content'
  const ul = document.createElement('ul')
  ul.className = 'initiative-list'
  content.appendChild(ul)
  scroll.appendChild(content)
  document.body.appendChild(scroll)
  return ul
}

describe('setupInitiativeList (smoke)', () => {
  it('wired sich auf, rendert initial und teardownt ohne Fehler', async () => {
    const { setupInitiativeList } = await import('./initiativeList.js')
    const ul = buildListScaffold()

    let teardown
    expect(() => {
      teardown = setupInitiativeList(ul)
    }).not.toThrow()

    await flushPromises()

    expect(obr.default.scene.items.getItems).toHaveBeenCalled()
    expect(typeof teardown).toBe('function')

    expect(() => teardown()).not.toThrow()
  })

  it('rendert Teilnehmer-Zeilen wenn die Szene Tracker-Tokens hat', async () => {
    const { TRACKER_ITEM_META_KEY } = await import('./participants.js')
    obr.items.length = 0
    obr.items.push({
      id: 'hero-smoke-1',
      name: 'Testheld',
      visible: true,
      metadata: {
        [TRACKER_ITEM_META_KEY]: { initiative: '12', heroGroup: [2, 4], phases: { links: [] } },
      },
    })

    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})

    const { setupInitiativeList } = await import('./initiativeList.js')
    const ul = buildListScaffold()
    const teardown = setupInitiativeList(ul)

    for (let i = 0; i < 12; i++) await flushPromises()

    const renderErrors = consoleError.mock.calls.filter((c) =>
      String(c[0]).includes('renderList failed')
    )

    const rows = ul.querySelectorAll('li.init-row')
    expect(renderErrors.length, renderErrors.map((c) => c.join(' ')).join('\n')).toBe(0)
    expect(rows.length).toBeGreaterThan(0)

    consoleError.mockRestore()
    teardown()
  })

  it('behält Zeilen bei transient metadatenlosem Szene-Snapshot', async () => {
    const { TRACKER_ITEM_META_KEY } = await import('./participants.js')
    const { getTrackedParticipantIds } = await import('./listState.js')
    const meta = {
      [TRACKER_ITEM_META_KEY]: { initiative: '12', phases: { links: [] } },
    }
    obr.items.length = 0
    obr.items.push({
      id: 'hero-smoke-2',
      name: 'Testheld',
      visible: true,
      metadata: meta,
    })

    const { setupInitiativeList } = await import('./initiativeList.js')
    const ul = buildListScaffold()
    const teardown = setupInitiativeList(ul)

    for (let i = 0; i < 12; i++) await flushPromises()
    expect(ul.querySelectorAll('li.init-row').length).toBeGreaterThan(0)
    expect(getTrackedParticipantIds()).toEqual(['hero-smoke-2'])

    const onChangeCb = obr.default.scene.items.onChange.mock.calls.at(-1)?.[0]
    expect(typeof onChangeCb).toBe('function')

    obr.items.length = 0
    obr.items.push({
      id: 'hero-smoke-2',
      name: 'Testheld',
      visible: true,
      metadata: {},
    })
    onChangeCb(obr.items)
    for (let i = 0; i < 12; i++) await flushPromises()

    expect(ul.querySelectorAll('li.init-row').length).toBeGreaterThan(0)
    expect(getTrackedParticipantIds()).toEqual(['hero-smoke-2'])

    teardown()
  })

  it('markiert Aktions-Icons und leeres Feld als tauschbar, L.H. nicht', async () => {
    const { TRACKER_ITEM_META_KEY } = await import('./participants.js')
    const { initEditAccess } = await import('./editAccess.js')
    obr.default.player.getId = vi.fn(async () => 'player-1')
    await initEditAccess()
    const hero = (id, extra) => ({
      id,
      name: id,
      visible: true,
      metadata: {
        [TRACKER_ITEM_META_KEY]: { initiative: '12', phases: { links: [] }, ...extra },
      },
    })
    obr.items.length = 0
    obr.items.push(
      hero('ang', { krFirstSlotKind: 'ang' }),
      hero('uo', { krFirstSlotKind: 'uo' }),
      hero('lh', { krFirstSlotKind: 'lh', lhMax: 3, lhRemaining: 2 })
    )

    const { setupInitiativeList } = await import('./initiativeList.js')
    const ul = buildListScaffold()
    const teardown = setupInitiativeList(ul)
    for (let i = 0; i < 12; i++) await flushPromises()

    const main = (id) =>
      ul.querySelector(`li[data-item-id="${id}"] .init-kr-primary-main`)
    expect(main('ang').classList).toContain('init-kr-primary-main--swappable')
    expect(main('uo').classList).toContain('init-kr-primary-main--swappable')
    expect(main('lh').classList).not.toContain('init-kr-primary-main--swappable')

    teardown()
  })

  it('zeigt die Zahl der Sternenkette erst ab dem zweiten Stern', async () => {
    const { TRACKER_ITEM_META_KEY } = await import('./participants.js')
    obr.items.length = 0
    obr.items.push({
      id: 'stern',
      name: 'stern',
      visible: true,
      metadata: {
        [TRACKER_ITEM_META_KEY]: {
          initiative: '12',
          krFirstSlotKind: 'sra',
          phases: { links: [{ id: 'zwei', parentId: null, offset: 8 }], rowPanelOpen: true },
          krZaoSlots: { zwei: { kind: 'sra', marks: 1 } },
        },
      },
    })

    const { setupInitiativeList } = await import('./initiativeList.js')
    const ul = buildListScaffold()
    const teardown = setupInitiativeList(ul)
    for (let i = 0; i < 12; i++) await flushPromises()

    const badges = [...ul.querySelectorAll('.init-kr-star-chain')]
    expect(badges.map((b) => b.textContent)).toEqual(['2'])
    expect(badges[0].closest('li').dataset.phaseLinkId).toBe('zwei')

    teardown()
  })

  it('verkleinert die Zahl der Sternenkette erst ab zwei Ziffern', async () => {
    const { markStarChain } = await import('./starChain.js')
    const icon = document.createElement('span')
    const wide = (n) => {
      markStarChain(icon, n)
      return icon.firstChild.classList.contains('init-kr-star-chain--wide')
    }
    expect([wide(9), wide(10), wide(12)]).toEqual([false, true, true])
  })

  it('hellt alle Zeilen des oben gezeigten Helden auf und wandert mit', async () => {
    const { TRACKER_ITEM_META_KEY } = await import('./participants.js')
    const hero = (id, initiative, links) => ({
      id,
      name: id,
      visible: true,
      metadata: {
        [TRACKER_ITEM_META_KEY]: {
          initiative,
          phases: { links, rowPanelOpen: true },
        },
      },
    })
    obr.items.length = 0
    obr.items.push(
      hero('anna', '14', [{ id: 'zwei', parentId: null, offset: 8 }]),
      hero('bert', '10', [])
    )

    const { setupInitiativeList } = await import('./initiativeList.js')
    const ul = buildListScaffold()
    const teardown = setupInitiativeList(ul)
    for (let i = 0; i < 12; i++) await flushPromises()

    const shown = () =>
      [...ul.querySelectorAll('.init-row--hero-shown')].map(
        (li) => li.dataset.itemId || li.dataset.phaseOwnerId
      )
    const select = async (id) => {
      ul.querySelector(`li[data-item-id="${id}"] .init-row-name`).click()
      await new Promise((r) => setTimeout(r, 300))
    }

    await select('anna')
    expect(shown()).toEqual(['anna', 'anna'])
    await select('bert')
    expect(shown()).toEqual(['bert'])

    teardown()
  })

  it('erzeugt das Hero-Settings-Panel (Backdrop + Dialog) und räumt es beim Teardown ab', async () => {
    const { setupInitiativeList } = await import('./initiativeList.js')
    const ul = buildListScaffold()

    const teardown = setupInitiativeList(ul)
    await flushPromises()

    const backdrop = document.querySelector('.kampf-hero-settings-backdrop')
    expect(backdrop).not.toBeNull()
    expect(backdrop.querySelector('.kampf-settings-panel')).not.toBeNull()

    teardown()
    expect(document.querySelector('.kampf-hero-settings-backdrop')).toBeNull()
  })
})

// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'

const showRings = vi.hoisted(() => vi.fn(async () => {}))
const items = vi.hoisted(() => [])
const access = vi.hoisted(() => ({ gm: true }))
const showSpokes = vi.hoisted(() => vi.fn(async () => {}))

vi.mock('@owlbear-rodeo/sdk', () => {
  const unsub = () => {}
  return {
    default: {
      isAvailable: true,
      scene: {
        grid: { getDpi: vi.fn(async () => 150) },
        items: {
          getItems: vi.fn(async () => items),
          onChange: vi.fn(() => unsub),
          updateItems: vi.fn(async () => {}),
        },
        local: {
          getItems: vi.fn(async () => []),
          addItems: vi.fn(async () => {}),
          deleteItems: vi.fn(async () => {}),
        },
      },
      player: {
        id: 'gm',
        onChange: vi.fn(() => unsub),
        getRole: vi.fn(async () => 'GM'),
        getSelection: vi.fn(async () => []),
        select: vi.fn(async () => {}),
      },
      action: { onOpenChange: vi.fn(() => unsub), isOpen: vi.fn(async () => true) },
      room: {
        getMetadata: vi.fn(async () => ({})),
        setMetadata: vi.fn(async () => {}),
        onMetadataChange: vi.fn(() => unsub),
      },
    },
    isImage: (item) => item?.type === 'IMAGE',
    isLabel: () => false,
    buildShape: () => ({}),
  }
})
vi.mock('./editAccess.js', () => ({
  isGmSync: vi.fn(() => access.gm),
  canEditSceneItem: vi.fn((item) => access.gm || item?.createdUserId === 'gm'),
  getPlayerIdSync: vi.fn(() => 'gm'),
  initEditAccess: vi.fn(async () => {}),
}))
vi.mock('./gridDistance.js', async (importOriginal) => ({
  ...(await importOriginal()),
  getGridContext: vi.fn(async () => ({ dpi: 150 })),
  resolveDistanceCenter: vi.fn(async () => ({ x: 0, y: 0 })),
  formatGridDistWithClass: vi.fn(async (_a, _b, x) => (x ? '12(X)' : '12')),
}))
vi.mock('./distanceRingsOverlay.js', async (importOriginal) => ({
  ...(await importOriginal()),
  showDistanceRingsFor: showRings,
  hideDistanceRings: vi.fn(async () => {}),
}))
vi.mock('./distanceSpokesOverlay.js', async (importOriginal) => ({
  ...(await importOriginal()),
  showDistanceSpokesFor: showSpokes,
  hideDistanceSpokes: vi.fn(async () => {}),
}))

const bow = {
  enabled: true,
  name: 'Bogen',
  bands: [
    { label: 'Sehr nah', schritt: 5 },
    { label: 'Nah', schritt: 15 },
  ],
}

async function probe(meta) {
  const { TRACKER_ITEM_META_KEY } = await import('./participants.js')
  items.length = 0
  items.push({
    id: 'hero',
    name: 'Held',
    visible: true,
    createdUserId: 'gm',
    position: { x: 0, y: 0 },
    metadata: {
      [TRACKER_ITEM_META_KEY]: { initiative: '15', phases: { links: [] }, ...meta },
    },
  })
  const { setupInitiativeList } = await import('./initiativeList.js')
  const ul = document.createElement('ul')
  ul.className = 'initiative-list'
  document.body.appendChild(ul)
  const teardown = setupInitiativeList(ul)
  const cell = await vi.waitFor(() => {
    const node = ul.querySelector('.init-dist-cell')
    if (!node) throw new Error('Dist-Kästchen fehlt')
    return node
  })
  cell.dispatchEvent(new Event('pointerdown', { bubbles: true }))
  await vi.waitFor(() => expect(showRings).toHaveBeenCalled())
  const specs = showRings.mock.calls.at(-1)[2]
  cell.dispatchEvent(new Event('pointerdown', { bubbles: true }))
  teardown?.()
  return specs
}

afterEach(() => {
  document.body.innerHTML = ''
  showRings.mockClear()
})

describe('Reichweiten-Profile auf der Karte', () => {
  it('angehaktes Profil wird als Kreise gezeichnet', async () => {
    const specs = await probe({ heroCustomDist: [bow] })
    expect(specs.map((s) => s.schritt)).toEqual([5, 15])
  })

  it.each([
    ['nicht angehakt', { heroCustomDist: [{ ...bow, enabled: false }] }],
    [
      'alter Sammelschalter aus',
      { heroCustomDist: [bow], heroDistRingVisible: { custom: false } },
    ],
  ])('keine Kreise: %s', async (_name, meta) => {
    expect(await probe(meta)).toEqual([])
  })
})

describe('eigene Distanz (X) bleibt geheim', () => {
  async function measure(owner) {
    const { TRACKER_ITEM_META_KEY } = await import('./participants.js')
    const token = (id, createdUserId, meta) => ({
      id,
      name: id,
      visible: true,
      createdUserId,
      position: { x: 0, y: 0 },
      metadata: {
        [TRACKER_ITEM_META_KEY]: { initiative: '15', phases: { links: [] }, ...meta },
      },
    })
    items.length = 0
    items.push(
      token('hero', owner, {
        heroDistClassXSchritt: '30',
        heroDistRingVisible: { X: false, m1: false, m2: false, sp: false },
      }),
      token('other', 'jemand', {})
    )
    const { setupInitiativeList } = await import('./initiativeList.js')
    const ul = document.createElement('ul')
    ul.className = 'initiative-list'
    document.body.appendChild(ul)
    const teardown = setupInitiativeList(ul)
    const find = (id) => ul.querySelector(`.init-dist-cell[data-dist-cell-item-id="${id}"]`)
    await vi.waitFor(() => expect(find('other')).not.toBeNull())
    const idleMarked = find('hero').classList.contains('init-dist-cell--idle-rings')
    find('hero').dispatchEvent(new Event('pointerdown', { bubbles: true }))
    const value = () => find('other').querySelector('.init-dist-cell__value').textContent
    await vi.waitFor(() => expect(value()).toMatch(/12/))
    await vi.waitFor(() => expect(showSpokes).toHaveBeenCalled())
    const result = { text: value(), lineX: showSpokes.mock.calls.at(-1)[2], idleMarked }
    find('hero').dispatchEvent(new Event('pointerdown', { bubbles: true }))
    teardown?.()
    return result
  }

  afterEach(() => {
    access.gm = true
    showSpokes.mockClear()
  })

  it.each([
    ['SL, fremder Held', true, 'jemand', '12(X)', 30, true],
    ['Spieler, eigener Held', false, 'gm', '12(X)', 30, true],
    ['Spieler, fremder Held', false, 'jemand', '12', null, false],
  ])('%s', async (_name, gm, owner, text, lineX, idleMarked) => {
    access.gm = gm
    expect(await measure(owner)).toEqual({ text, lineX, idleMarked })
  })
})

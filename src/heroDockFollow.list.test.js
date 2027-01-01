// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ROUND_END_STEP_ID, ROUND_START_STEP_ID } from './combatStepIds.js'

const env = vi.hoisted(() => {
  const unsub = () => {}
  const state = {
    items: [],
    gm: true,
    combat: { started: false },
    listeners: new Set(),
  }
  return {
    state,
    sdk: {
      scene: {
        items: {
          getItems: vi.fn(async () => state.items),
          onChange: vi.fn(() => unsub),
          updateItems: vi.fn(async () => {}),
        },
      },
      player: {
        id: 'player-a',
        onChange: vi.fn(() => unsub),
        getRole: vi.fn(async () => 'GM'),
        getSelection: vi.fn(async () => []),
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
  default: env.sdk,
  isImage: () => false,
  isLabel: () => false,
}))

vi.mock('./editAccess.js', async (importOriginal) => ({
  ...(await importOriginal()),
  isGmSync: () => env.state.gm,
  canEditSceneItem: (item) =>
    env.state.gm || item?.createdUserId === 'player-a',
}))

vi.mock('./combatRoom.js', async (importOriginal) => ({
  ...(await importOriginal()),
  getCombat: () => env.state.combat,
  onCombatChange: (fn) => {
    env.state.listeners.add(fn)
    return () => env.state.listeners.delete(fn)
  },
}))

const wait = (ms) => new Promise((r) => setTimeout(r, ms))

let teardown

async function setup() {
  const { TRACKER_ITEM_META_KEY } = await import('./participants.js')
  const hero = (id, name, ini, owner) => ({
    id,
    name,
    visible: true,
    createdUserId: owner,
    metadata: {
      [TRACKER_ITEM_META_KEY]: { initiative: ini, phases: { links: [] } },
    },
  })
  env.state.items = [
    hero('foe', 'Ork', '18', 'gm'),
    hero('own-high', 'Alrik', '14', 'player-a'),
    hero('own-low', 'Berta', '7', 'player-a'),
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
  await wait(80)
  return ul
}

async function navigate(currentItemId, extra = {}) {
  env.state.combat = {
    started: true,
    round: 1,
    roundIntroPending: false,
    currentItemId,
    currentPhaseLinkId: null,
    ...extra,
  }
  for (const fn of env.state.listeners) fn()
  await wait(80)
}

const dock = () => document.getElementById('kampf-hero-dock')
const title = () => dock().querySelector('.kampf-hero-dock__title').textContent
const toggle = () => dock().querySelector('.kampf-hero-dock__toggle')
const blocks = () => document.querySelectorAll('.init-hero-ex')

async function clickName(ul, id) {
  ul.querySelector(`li[data-item-id="${id}"] .init-row-name`).click()
  await wait(320)
}

beforeEach(() => {
  env.state.gm = true
  env.state.combat = { started: false }
  env.state.listeners.clear()
})

afterEach(() => {
  teardown?.()
  document.body.innerHTML = ''
})

describe('Meister: Heldenbereich folgt der Navigation', () => {
  it('zeigt vor dem Kampf nichts, zu Beginn die höchste INI', async () => {
    await setup()
    expect(title()).toBe('')
    await navigate(ROUND_START_STEP_ID)
    expect(title()).toBe('Ork')
    expect(blocks()).toHaveLength(1)
  })

  it('springt mit jedem Schritt mit, auch an den Rundengrenzen', async () => {
    const ul = await setup()
    await navigate(ROUND_START_STEP_ID)
    await navigate('own-high')
    expect(title()).toBe('Alrik')
    await navigate('own-low', { currentPhaseLinkId: 'zao' })
    expect(title()).toBe('Berta')
    await navigate(ROUND_END_STEP_ID)
    expect(title()).toBe('Ork')

    /* Manuelle Auswahl gilt bis zum nächsten Schritt. */
    await clickName(ul, 'own-low')
    await navigate(ROUND_END_STEP_ID)
    expect(title()).toBe('Berta')
    await navigate('own-high')
    expect(title()).toBe('Alrik')
    expect(blocks()).toHaveLength(1)
  })

  it('bleibt beim Weiterschalten eingeklappt', async () => {
    await setup()
    await navigate(ROUND_START_STEP_ID)
    toggle().click()
    await navigate('own-high')
    expect(title()).toBe('Alrik')
    expect(blocks()).toHaveLength(0)
  })
})

describe('Spieler: eigener Held als Standard', () => {
  beforeEach(() => {
    env.state.gm = false
  })

  it('steht schon vor Kampfbeginn oben (höchste INI der eigenen)', async () => {
    await setup()
    expect(title()).toBe('Alrik')
    expect(blocks()).toHaveLength(1)
  })

  it('Kampfbeginn klappt den gewählten Helden auf, Navigation wechselt nicht', async () => {
    const ul = await setup()
    await clickName(ul, 'own-low')
    toggle().click()
    await navigate(ROUND_START_STEP_ID)
    expect(title()).toBe('Berta')
    expect(blocks()).toHaveLength(1)
    await navigate('own-high')
    expect(title()).toBe('Berta')
  })
})

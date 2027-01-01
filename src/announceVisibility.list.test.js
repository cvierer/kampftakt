// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ROUND_END_STEP_ID, ROUND_START_STEP_ID } from './combatStepIds.js'

const env = vi.hoisted(() => {
  const unsub = () => {}
  const state = {
    items: [],
    conceal: true,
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
        getRole: vi.fn(async () => 'PLAYER'),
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
  isGmSync: () => false,
  canEditSceneItem: (item) => item?.createdUserId === 'player-a',
}))

vi.mock('./combatRoom.js', async (importOriginal) => ({
  ...(await importOriginal()),
  getCombat: () => env.state.combat,
  onCombatChange: (fn) => {
    env.state.listeners.add(fn)
    return () => env.state.listeners.delete(fn)
  },
}))

vi.mock('./roomSettings.js', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    getRoomSettings: () => ({
      ...actual.getRoomSettings(),
      concealAnnouncements: env.state.conceal,
    }),
  }
})

const wait = (ms) => new Promise((r) => setTimeout(r, ms))

let teardown

async function setup(extraMeta = {}) {
  const { TRACKER_ITEM_META_KEY } = await import('./participants.js')
  const hero = (id, ini, owner) => ({
    id,
    name: id,
    visible: true,
    createdUserId: owner,
    metadata: {
      [TRACKER_ITEM_META_KEY]: {
        initiative: ini,
        krAbw: 0,
        phases: {
          rowPanelOpen: true,
          links: [{ id: `zao-${id}`, parentId: null, offset: 8 }],
        },
        krZaoSlots: { [`zao-${id}`]: { kind: 'ang', marks: 1 } },
        ...extraMeta[id],
      },
    },
  })
  env.state.items = [hero('foe', '18', 'gm'), hero('own', '12', 'player-a')]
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

async function navigate(currentItemId) {
  env.state.combat = {
    started: true,
    round: 1,
    roundIntroPending: false,
    currentItemId,
    currentPhaseLinkId: null,
  }
  for (const fn of env.state.listeners) fn()
  await wait(80)
}

function look(ul, id) {
  const row = ul.querySelector(`li[data-item-id="${id}"]`)
  return {
    questionMarks: row.querySelectorAll('.init-announce-hidden').length,
    action: Boolean(row.querySelector('.init-kr-primary-shell')),
    shields: Boolean(row.querySelector('.init-kr-abw-split-shell')),
    freeAction: Boolean(row.querySelector('.init-fa-cell')),
    extraRows: ul.querySelectorAll(`li[data-phase-owner-id="${id}"]`).length,
  }
}

const concealed = {
  questionMarks: 2,
  action: false,
  shields: false,
  freeAction: true,
  extraRows: 1,
}
const revealed = {
  questionMarks: 0,
  action: true,
  shields: true,
  freeAction: true,
  extraRows: 1,
}

beforeEach(() => {
  env.state.conceal = true
  env.state.combat = { started: false }
  env.state.listeners.clear()
})

afterEach(() => {
  teardown?.()
  document.body.innerHTML = ''
})

describe('Verdeckte Ansage in der Liste', () => {
  it('deckt beim Weiterschalten auf und beim Zurück wieder zu', async () => {
    const ul = await setup()
    await navigate(ROUND_START_STEP_ID)
    expect(look(ul, 'foe')).toEqual(concealed)
    expect(look(ul, 'own')).toEqual(revealed)

    await navigate('foe')
    expect(look(ul, 'foe')).toEqual(revealed)
    await navigate('own')
    await navigate(ROUND_END_STEP_ID)
    expect(look(ul, 'foe')).toEqual(revealed)

    await navigate(ROUND_START_STEP_ID)
    expect(look(ul, 'foe')).toEqual(concealed)
  })

  it.each([
    ['2. Aktion als Angriff', { krZaoSlots: { 'zao-foe': { kind: 'ang', marks: 1 } } }],
    ['2. Aktion als L.H.', { krZaoSlots: { 'zao-foe': { kind: 'lh', marks: 1 } }, lhMax: 3, lhRemaining: 3 }],
    ['L.H.-Ende', { phases: { rowPanelOpen: true, links: [{ id: 'zao-foe', parentId: null, offset: 8, lhEnd: true }] }, krZaoSlots: { 'zao-foe': { kind: 'lh', marks: 1 } }, lhMax: 3, lhRemaining: 0, lhDoneRound: 1, lhDoneIni: 10 }],
  ])('verdeckte Zusatzzeile verrät nichts: %s', async (_name, meta) => {
    const ul = await setup({ foe: meta })
    await navigate(ROUND_START_STEP_ID)
    const rows = ul.querySelectorAll('li[data-phase-owner-id="foe"]')
    expect(rows.length).toBeGreaterThan(0)
    for (const row of rows) {
      expect(row.querySelectorAll('.init-announce-hidden').length).toBe(1)
      expect(row.querySelector('.init-kr-primary-shell')).toBeNull()
      expect(row.querySelector('.init-col-lh').childElementCount).toBe(0)
      const titles = [...row.querySelectorAll('[title]')].map((n) => n.title)
      expect(` ${row.textContent} ${titles.join(' ')}`).not.toMatch(/L\.?H\.?|Längerfristig/)
    }
  })

  it('ausgeschaltet bleibt alles sichtbar', async () => {
    env.state.conceal = false
    const ul = await setup()
    await navigate(ROUND_START_STEP_ID)
    expect(look(ul, 'foe')).toEqual(revealed)
  })
})

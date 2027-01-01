// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const access = vi.hoisted(() => ({ canEdit: true }))

const combatState = vi.hoisted(() => ({
  started: true,
  round: 1,
  roundIntroPending: false,
  currentItemId: 'hero-foreign',
  currentPhaseLinkId: null,
}))

const actionStampsState = vi.hoisted(() => ({
  entries: [] /** @type {object[]} */,
}))

const localAddedItems = vi.hoisted(() => [] /** @type {object[]} */)

const obr = vi.hoisted(() => {
  const unsub = () => {}
  const items = []
  return {
    items,
    default: {
      isAvailable: true,
      scene: {
        grid: {
          getDpi: vi.fn(async () => 150),
        },
        items: {
          getItems: vi.fn(async () => items),
          onChange: vi.fn(() => unsub),
          updateItems: vi.fn(async () => {}),
        },
        local: {
          getItems: vi.fn(async () => []),
          addItems: vi.fn(async (arr) => {
            localAddedItems.push(...arr)
          }),
          deleteItems: vi.fn(async () => {}),
        },
      },
      player: {
        id: 'player-viewer',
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
  default: obr.default,
  isImage: (item) => item?.type === 'IMAGE',
  isLabel: () => false,
  buildShape: () => {
    const obj = { style: {} }
    const builder = {
      id(v) { obj.id = v; return builder },
      name(v) { obj.name = v; return builder },
      layer(v) { obj.layer = v; return builder },
      shapeType(v) { obj.shapeType = v; return builder },
      width(v) { obj.width = v; return builder },
      height(v) { obj.height = v; return builder },
      position(v) { obj.position = v; return builder },
      rotation(v) { obj.rotation = v; return builder },
      fillColor(v) { obj.style.fillColor = v; return builder },
      fillOpacity(v) { obj.style.fillOpacity = v; return builder },
      strokeColor(v) { obj.style.strokeColor = v; return builder },
      strokeOpacity(v) { obj.style.strokeOpacity = v; return builder },
      strokeWidth(v) { obj.style.strokeWidth = v; return builder },
      locked(v) { obj.locked = v; return builder },
      disableHit(v) { obj.disableHit = v; return builder },
      visible(v) { obj.visible = v; return builder },
      zIndex(v) { obj.zIndex = v; return builder },
      build() { return obj },
    }
    return builder
  },
}))

vi.mock('./editAccess.js', () => ({
  isGmSync: vi.fn(() => false),
  canEditSceneItem: vi.fn(() => access.canEdit),
  getPlayerIdSync: vi.fn(() => 'player-viewer'),
  initEditAccess: vi.fn(async () => {}),
}))

vi.mock('./combatRoom.js', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    getCombat: vi.fn(() => ({ ...combatState })),
    getActionStamps: vi.fn(() => ({ entries: [...actionStampsState.entries] })),
    getIniTieOrder: vi.fn(() => []),
    onCombatChange: vi.fn(() => () => {}),
    onActionStampsChange: vi.fn(() => () => {}),
    onIniTieOrderChange: vi.fn(() => () => {}),
  }
})

let rafSpy

function normalizeCssColor(color) {
  const probe = document.createElement('span')
  probe.style.color = color
  return probe.style.color
}

async function flushPromises() {
  for (let i = 0; i < 20; i++) await Promise.resolve()
}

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

beforeEach(() => {
  localAddedItems.length = 0
  actionStampsState.entries = []
  rafSpy = vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((cb) => {
    cb(performance.now())
    return 0
  })
})

afterEach(() => {
  rafSpy?.mockRestore()
  document.body.innerHTML = ''
  vi.clearAllMocks()
  access.canEdit = true
})

describe('PA-Erschwernis in der Liste', () => {
  it.each([
    [undefined, '\u21934'],
    [2, '\u21932'],
    [0, null],
  ])('Einstellung %s zeigt %s auf dem Schild', async (setting, expected) => {
    const { TRACKER_ITEM_META_KEY } = await import('./participants.js')
    obr.items.length = 0
    obr.items.push({
      id: 'hero-foreign',
      name: 'Held',
      visible: true,
      createdUserId: 'other-player',
      metadata: {
        [TRACKER_ITEM_META_KEY]: {
          initiative: '15',
          phases: { links: [] },
          krFirstSlotKind: 'uo',
          krPrimaryVoidByAbwTransfer: true,
          krAng: 1,
          krAbw: 2,
          heroPaPenaltyAtPa: setting,
        },
      },
    })
    const { setupInitiativeList } = await import('./initiativeList.js')
    const ul = buildListScaffold()
    setupInitiativeList(ul)
    await flushPromises()

    const row = ul.querySelector('li[data-item-id="hero-foreign"]')
    expect(row.querySelector('.init-kr-abw-shield')).not.toBeNull()
    const badges = row.querySelectorAll('.init-kr-abw-shield__pa-penalty')
    expect(badges.length > 0 ? badges[0].textContent : null).toBe(expected)
  })
})
describe('Sichtbarkeit und Schwert am 2.AO', () => {
  async function render(meta) {
    const { TRACKER_ITEM_META_KEY } = await import('./participants.js')
    obr.items.length = 0
    obr.items.push({
      id: 'hero-foreign',
      name: 'Held',
      visible: true,
      createdUserId: 'other-player',
      metadata: {
        [TRACKER_ITEM_META_KEY]: {
          initiative: '15',
          phases: { links: [] },
          ...meta,
        },
      },
    })
    const { setupInitiativeList } = await import('./initiativeList.js')
    const ul = buildListScaffold()
    setupInitiativeList(ul)
    await flushPromises()
    return ul
  }

  const zao = (extra = {}, kind = 'ang', link = {}) => ({
    phases: {
      rowPanelOpen: true,
      links: [{ id: 'zao-1', parentId: null, offset: 8, ...link }],
    },
    krZaoSlots: { 'zao-1': { kind, marks: 1 } },
    ...extra,
  })
  const swordBadges = (ul) =>
    [...ul.querySelectorAll('.init-kr-primary-at-penalty')].map((n) => n.textContent)

  it('fremde Spieler sehen keine PA-Erschwernis auf dem Schild', async () => {
    access.canEdit = false
    const ul = await render({
      krFirstSlotKind: 'uo',
      krPrimaryVoidByAbwTransfer: true,
      krAng: 1,
      krAbw: 0,
    })
    expect(ul.querySelector('.init-kr-abw-shield')).not.toBeNull()
    expect(ul.querySelector('.init-kr-abw-shield__pa-penalty')).toBeNull()
  })

  it('Schwert im 2.AO zeigt Standard 4, nicht am Mutterobjekt', async () => {
    expect(swordBadges(await render(zao()))).toEqual(['\u21934'])
  })

  it('nutzt die Einstellung PA-AT', async () => {
    expect(swordBadges(await render(zao({ heroAtPenaltyPaAt: 2 })))).toEqual(['\u21932'])
  })

  it.each([
    ['Wert 0', zao({ heroAtPenaltyPaAt: 0 })],
    ['S.R.A.', zao({}, 'sra')],
  ])('keine Markierung: %s', async (_name, meta) => {
    expect(swordBadges(await render(meta))).toEqual([])
  })

  it.each([
    [undefined, ['\u21939']],
    [5, ['\u21935']],
    [0, []],
  ])('Zusatz-AT mit Einstellung %s', async (setting, expected) => {
    const meta = zao(
      { heroExtraAngCount: 1, heroAtPenaltyZat: setting },
      'ang',
      { heroExtra: 'ang' }
    )
    expect(swordBadges(await render(meta))).toEqual(expected)
  })

  it.each([true, false])('Zusatzparade gesperrt=%s', async (locked) => {
    /* krAbw 0 = ein Schild, 1 = keins */
    const ul = await render({
      krAbw: locked ? 0 : 1,
      heroExtraParCount: 1,
      krParadeExtra: 0,
    })
    const parade = ul.querySelector('.init-kr-abw-shield--parade-extra')
    expect(parade.classList.contains('init-kr-abw-shield--locked')).toBe(locked)
  })

  it('nur der Stempel der Zusatzparade ist neben der INI schwarz', async () => {
    const id = 'hero-foreign'
    const stamp = { itemId: id, field: 'krAbw', anchorRowId: id, anchorPhaseLinkId: null }
    actionStampsState.entries = [
      { ...stamp, id: 'stamp_1_a' },
      { ...stamp, id: 'stamp_2_b', paradeExtra: true, paradeExtraSlot: 0 },
    ]
    try {
      const ul = await render({ heroExtraParCount: 1 })
      const segments = ul.querySelectorAll('.init-col-abw-stamps .init-stamp-panel__seg--abw')
      expect(
        [...segments].map((n) => Boolean(n.querySelector('.init-kr-abw-shield__svg--parade')))
      ).toEqual([false, true])
    } finally {
      actionStampsState.entries = []
    }
  })

  it('umgewandeltes Schild ist gesperrt, solange ein reguläres da ist', async () => {
    const ul = await render({
      krFirstSlotKind: 'uo',
      krPrimaryVoidByAbwTransfer: true,
      krAbw: 2,
    })
    const blue = [...ul.querySelectorAll('.init-kr-abw-shield')]
    expect(
      blue.map((n) => n.classList.contains('init-kr-abw-shield--locked'))
    ).toEqual([false, true])
  })

  it('fremde Spieler sehen nichts am Schwert', async () => {
    access.canEdit = false
    expect(swordBadges(await render(zao()))).toEqual([])
  })

  const splitBadges = (ul) =>
    [...ul.querySelectorAll('.init-kr-abw-shield__split')].map((n) => n.textContent)

  it.each([
    ['/2', { heroAbwSplit: 2 }, ['2']],
    ['/3 nach einer Teilparade', { heroAbwSplit: 3, krAbwSplitUsed: 1 }, ['2']],
    ['aus', {}, []],
    ['mit Zusatzparade', { heroAbwSplit: 2, heroExtraParCount: 1 }, []],
    [
      'nur umgewandeltes Schild',
      { heroAbwSplit: 2, krFirstSlotKind: 'uo', krPrimaryVoidByAbwTransfer: true, krAng: 1 },
      [],
    ],
  ])('aufgespaltene Parade: %s', async (_name, extra, expected) => {
    expect(splitBadges(await render({ krAbw: 0, ...extra }))).toEqual(expected)
  })

  it('Kopf der Einstellungen hat keinen Untertext', async () => {
    const { buildHeroSettingsPanelHtml } = await import('./heroSettingsPanelDom.js')
    const host = document.createElement('div')
    host.innerHTML = buildHeroSettingsPanelHtml()
    const head = host.querySelector('.kampf-settings-panel__head')
    expect(head.textContent.trim()).toBe('Einstellungen')
  })
})
// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const access = vi.hoisted(() => ({ canEdit: true, gm: false }))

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
  isGmSync: vi.fn(() => access.gm),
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
  access.gm = false
})

describe('Einstellungsfenster über das Zahnrad', () => {
  async function openWindow(meta = {}) {
    const { TRACKER_ITEM_META_KEY } = await import('./participants.js')
    const hero = {
      id: 'hero-foreign',
      name: 'Held',
      visible: true,
      createdUserId: 'player-viewer',
      metadata: {
        [TRACKER_ITEM_META_KEY]: { initiative: '15', phases: { links: [] }, ...meta },
      },
    }
    obr.items.length = 0
    obr.items.push(hero)
    obr.default.scene.items.updateItems.mockImplementation(async (_ids, fn) => fn(obr.items))
    const { setupInitiativeList } = await import('./initiativeList.js')
    const ul = buildListScaffold()
    setupInitiativeList(ul)
    await flushPromises()
    document.querySelector('.init-row-extra-gear').click()
    await flushPromises()
    const panel = document.querySelector('.kampf-settings-panel--hero')
    const q = (s) => panel.querySelector(s)
    const tabs = () =>
      [...panel.querySelectorAll('.kampf-settings-panel__tab')].map((t) => t.textContent)
    const save = async () => {
      q('[data-kampf-hero-settings-save]').click()
      await new Promise((resolve) => setTimeout(resolve, 20))
    }
    const change = (s, checked) => {
      q(s).checked = checked
      q(s).dispatchEvent(new Event('change'))
    }
    return { q, tabs, save, change, stored: () => hero.metadata[TRACKER_ITEM_META_KEY] }
  }

  it('Spieler: eigene Reiter, speichert PA→AT', async () => {
    const w = await openWindow()
    expect(w.tabs()).toEqual(['Held', 'Aktionen', 'LE & Tod', 'Distanzen'])
    expect(w.q('[data-player-paat]').checked).toBe(true)
    w.change('[data-player-paat]', false)
    await w.save()
    expect(w.stored().heroPaAtAllowed).toBe(false)
    expect(w.stored().heroAtPenaltyZat).toBeUndefined()
    expect(w.stored().heroActionPoolMax).toBeUndefined()
  })

  it('SL: Speichern überschreibt Parade und Ansage-Regel des Spielers nicht', async () => {
    access.gm = true
    const w = await openWindow({ heroExtraParCount: 1, convertAllowFirstPhase: true })
    expect(w.q('#kampf-hero-settings-par-count').value).toBe('1')
    expect(w.q('input[name="kampf-hero-convert-announce"]:checked').value).toBe('firstPhase')
    await w.save()
    expect(w.stored().heroExtraParCount).toBe(1)
    expect(w.stored().convertAllowFirstPhase).toBe(true)
  })

  it('SL: sieht abgeschaltetes \u201eunfähig\u201c und überschreibt die Todesregel nicht', async () => {
    access.gm = true
    const w = await openWindow({
      heroExUnfaehigOff: true,
      heroDeathMode: 'minusOnePointFiveKo',
    })
    expect(w.q('[data-kampf-hero-unfaehig-enabled]').checked).toBe(false)
    await w.save()
    expect(w.stored().heroExUnfaehigOff).toBe(true)
    expect(w.stored().heroDeathMode).toBe('minusOnePointFiveKo')
  })

  it('Spieler: speichert eigene Distanz und Profil', async () => {
    const w = await openWindow()
    const own = w.q('[data-player-dist] [data-dist-own]')
    own.value = '20'
    own.dispatchEvent(new Event('input'))
    w.change('[data-player-dist] [data-dist-ring="X"]', true)
    w.q('[data-player-dist] [data-dist-add]').click()
    const band = w.q('[data-player-dist] [data-dist-band="0"]')
    band.value = '15'
    band.dispatchEvent(new Event('input'))
    await w.save()
    expect(w.stored().heroDistClassXSchritt).toBe('20')
    expect(w.stored().heroDistRingVisible.X).toBe(true)
    expect(w.stored().heroCustomDist[0].enabled).toBe(true)
  })

  it('SL: Speichern lässt Karten-Werte des Spielers unverändert', async () => {
    access.gm = true
    const profiles = [
      { enabled: true, name: 'Bogen', bands: [{ label: 'Nah', schritt: 5 }] },
    ]
    const w = await openWindow({
      heroDistClassXSchritt: '20',
      heroCustomDist: profiles,
    })
    expect(w.q('[data-kampf-hero-dist] [data-dist-own]').value).toBe('20')
    await w.save()
    expect(w.stored().heroDistClassXSchritt).toBe('20')
    expect(w.stored().heroCustomDist).toEqual(profiles)
  })

  it('Spieler ohne Freigabe kann nur schließen', async () => {
    const w = await openWindow({ heroPlayerSettingsAllowed: false })
    expect(w.q('[data-player-paat]').disabled).toBe(true)
    expect(w.q('[data-kampf-hero-settings-save]').textContent).toBe('Schließen')
  })

  it('SL: sieht den Spielerwert und kann die Freigabe entziehen', async () => {
    access.gm = true
    const w = await openWindow({ heroExtraAngCount: 1, heroPaAtAllowed: false })
    expect(w.tabs()).toContain('Wunden & Zonen')
    expect(w.q('#kampf-hero-settings-ang-count').value).toBe('1')
    expect(w.q('[data-kampf-hero-paat-allowed]').checked).toBe(false)
    expect(w.q('[data-kampf-hero-player-allowed]').checked).toBe(true)
    w.change('[data-kampf-hero-player-allowed]', false)
    await w.save()
    expect(w.stored().heroPlayerSettingsAllowed).toBe(false)
    expect(w.stored().heroPaAtAllowed).toBe(false)
    expect(w.stored().heroExtraAngCount).toBe(1)
  })
})

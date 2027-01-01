import { beforeEach, describe, expect, it, vi } from 'vitest'

const fake = vi.hoisted(() => ({
  /** @type {Map<string, any>} */
  local: new Map(),
  itemListeners: new Set(),
  getItems: null,
  getDpi: null,
}))

vi.mock('@owlbear-rodeo/sdk', () => {
  const buildShape = () => {
    const item = {}
    const builder = new Proxy(
      {},
      {
        get: (_, prop) =>
          prop === 'build'
            ? () => item
            : (value) => {
                item[prop] = value
                return builder
              },
      }
    )
    return builder
  }
  return {
    default: {
      isAvailable: true,
      player: { onChange: () => () => {} },
      scene: {
        grid: { getDpi: () => fake.getDpi() },
        items: {
          getItems: () => fake.getItems(),
          onChange: (fn) => {
            fake.itemListeners.add(fn)
            return () => fake.itemListeners.delete(fn)
          },
        },
        local: {
          getItems: async () => [...fake.local.values()],
          addItems: async (items) => {
            for (const it of items) fake.local.set(it.id, it)
          },
          deleteItems: async (ids) => {
            for (const id of ids) fake.local.delete(id)
          },
        },
      },
    },
    buildShape,
    isImage: (item) => Boolean(item?.image),
  }
})

vi.mock('./editAccess.js', () => ({
  isGmSync: () => true,
  canEditSceneItem: () => true,
}))

vi.mock('./roomSettings.js', () => ({
  getRoomSettings: () => ({ showOrientationRings: true }),
  onRoomSettingsChange: () => () => {},
}))

const hero = {
  id: 'h1',
  image: { width: 100, height: 100 },
  layer: 'CHARACTER',
  visible: true,
  position: { x: 0, y: 0 },
  metadata: { 'kampftakt.tracker/metadata': { heroExLe: '10' } },
}

function deferred() {
  let resolve
  const promise = new Promise((r) => {
    resolve = r
  })
  return { promise, resolve }
}

const flush = () => new Promise((r) => setTimeout(r, 0))
const emitItems = (items) => fake.itemListeners.forEach((fn) => fn(items))

/** Der erste DPI-Abruf haengt, alle weiteren antworten sofort. */
function holdFirstDpi() {
  const gate = deferred()
  let calls = 0
  fake.getDpi = () => (calls++ === 0 ? gate.promise : Promise.resolve(100))
  return () => gate.resolve(100)
}

const overlays = [
  [
    'Vitalbalken',
    async () => (await import('./heroVitalBarsOverlay.js')).setupHeroVitalBars(),
  ],
  [
    'Orientierungsringe',
    async () =>
      (
        await import('./heroOrientationRingsOverlay.js')
      ).setupHeroOrientationRings(),
  ],
]

beforeEach(() => {
  vi.resetModules()
  fake.local.clear()
  fake.itemListeners.clear()
  fake.getItems = async () => []
  fake.getDpi = async () => 100
})

describe.each(overlays)('Overlay-Sync: %s', (_name, setup) => {
  it('laesst einen aelteren Lauf den neueren Stand nicht ueberschreiben', async () => {
    await setup()
    await flush()
    const release = holdFirstDpi()
    emitItems([hero])
    emitItems([])
    await flush()
    release()
    await flush()
    expect(fake.local.size).toBe(0)
  })

  it('blendet nach cleanup waehrend eines Laufs nichts wieder ein', async () => {
    const overlay = await setup()
    await flush()
    const release = holdFirstDpi()
    emitItems([hero])
    overlay.cleanup()
    await flush()
    release()
    await flush()
    overlay.refresh([hero])
    await flush()
    expect(fake.local.size).toBe(0)
  })

  it('verwirft ein spaetes erstes getItems nach einem onChange', async () => {
    const initial = deferred()
    fake.getItems = () => initial.promise
    await setup()
    emitItems([hero])
    await flush()
    const shown = fake.local.size
    expect(shown).toBeGreaterThan(0)
    initial.resolve([])
    await flush()
    expect(fake.local.size).toBe(shown)
  })

  it('zeigt nach mehreren schnellen Events keine doppelten Items', async () => {
    await setup()
    await flush()
    emitItems([hero])
    await flush()
    const shown = fake.local.size
    emitItems([hero])
    emitItems([hero])
    emitItems([hero])
    await flush()
    expect(fake.local.size).toBe(shown)
  })
})

describe('Overlay-Sync: verwaiste Vitalbalken', () => {
  it('entfernt alte eigene Balken und laesst fremde Items stehen', async () => {
    const orphan = 'kampftakt/hero-vital/weg/le/bg'
    fake.local.set(orphan, { id: orphan })
    fake.local.set('fremd', { id: 'fremd' })
    await overlays[0][1]()
    await flush()
    expect([...fake.local.keys()]).toEqual(['fremd'])
  })
})

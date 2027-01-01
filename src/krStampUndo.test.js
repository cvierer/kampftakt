import { rawActionStamps } from './actionStampStore.js'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const META = 'kampftakt.tracker/metadata'
const scene = vi.hoisted(() => ({ items: [], room: {} }))

vi.mock('@owlbear-rodeo/sdk', () => ({
  isImage: () => false,
  isLabel: () => false,
  default: {
    isAvailable: true,
    room: {
      getMetadata: async () => structuredClone(scene.room),
      setMetadata: async (patch) => Object.assign(scene.room, patch),
    },
    scene: {
      items: {
        getItems: async () => structuredClone(scene.items),
        updateItems: async (ids, fn) =>
          fn(scene.items.filter((i) => ids.includes(i.id))),
      },
    },
  },
}))
vi.mock('./editAccess.js', () => ({
  canEditSceneItem: () => true,
  isGmSync: () => true,
}))

const { patchKrCounterByDelta, undoKrActionStamp } = await import(
  './krCounters.js'
)

const meta = () => scene.items[0].metadata[META]
const stampIds = () => rawActionStamps(scene.room).entries.map((e) => e.id)

beforeEach(() => {
  scene.room = {}
  scene.items = [{ id: 'h', name: 'Held', metadata: { [META]: {} } }]
})

describe('Stempel setzen und zurücknehmen', () => {
  it('verbraucht bei zwei Angriffs-Ladungen eine und gibt sie zurück', async () => {
    Object.assign(meta(), { krAng: 2, krPrimaryLadung: 2 })
    await patchKrCounterByDelta('h', 'krAng', 1)
    expect(meta().krAng).toBe(0) // 0 = eine Ladung
    await undoKrActionStamp(stampIds()[0])
    expect(meta().krAng).toBe(2)
    expect(stampIds()).toEqual([])
  })

  it('beachtet beim Zurücknehmen das F.A.-Maximum des Helden', async () => {
    Object.assign(meta(), { heroFaMax: 4, krFreeAction: 4 })
    scene.room['kampftakt.tracker/actionStamps'] = {
      anchorId: 'h',
      entries: [{ id: 's1', itemId: 'h', field: 'krFreeAction' }],
    }
    await undoKrActionStamp('s1')
    expect(meta().krFreeAction).toBe(3)
  })
})

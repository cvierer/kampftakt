import { describe, expect, it, vi } from 'vitest'

const room = vi.hoisted(() => ({ meta: {} }))

vi.mock('@owlbear-rodeo/sdk', () => ({
  default: {
    room: {
      getMetadata: async () => ({ ...room.meta }),
      setMetadata: async (patch) => {
        Object.assign(room.meta, patch)
      },
    },
  },
}))
vi.mock('./editAccess.js', () => ({ isGmSync: () => true }))

const { getRoomSettings, patchRoomSettings } = await import('./roomSettings.js')

const SWITCHES = [
  'highIniFreeActions',
  'showActionStamps',
  'showOrientationRings',
  'countStarChain',
]

describe('Raum-Regeln: Schalter', () => {
  it('sind ohne gespeicherten Wert an', async () => {
    for (const key of SWITCHES) expect(getRoomSettings()[key]).toBe(true)
    await patchRoomSettings((cur) => cur)
    for (const key of SWITCHES) expect(getRoomSettings()[key]).toBe(true)
  })

  it.each(SWITCHES)('%s bleibt aus, wenn die SL es abschaltet', async (key) => {
    await patchRoomSettings((cur) => ({ ...cur, [key]: false }))
    expect(getRoomSettings()[key]).toBe(false)
    await patchRoomSettings((cur) => cur)
    expect(getRoomSettings()[key]).toBe(false)
  })
})


describe('L.H.-Zählfeld', () => {
  it('ist ohne gespeicherten Wert aus und bleibt an, wenn die SL es einschaltet', async () => {
    expect(getRoomSettings().showLhCounter).toBe(false)
    await patchRoomSettings((cur) => ({ ...cur, showLhCounter: true }))
    await patchRoomSettings((cur) => cur)
    expect(getRoomSettings().showLhCounter).toBe(true)
  })
})

// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ items: [] }))

vi.mock('@owlbear-rodeo/sdk', () => ({
  default: { scene: { items: { getItems: async () => env.items } } },
  isImage: () => false,
  isLabel: () => false,
}))

describe('navOrderMemory', () => {
  it('kennt die Zugreihenfolge auch nach dem Neuladen', async () => {
    const steps = ['A', 'B', 'C'].map((id) => ({ kind: 'token', id }))
    const combat = { started: true, round: 1, currentItemId: 'B' }
    await (await import('./navOrderMemory.js')).rememberNavOrder(combat, steps)

    vi.resetModules()
    const reloaded = await import('./navOrderMemory.js')
    const remaining = [steps[0], steps[2]]
    expect(await reloaded.rememberedNeighbor(combat, remaining, 1)).toEqual(steps[2])
    expect(await reloaded.rememberedNeighbor(combat, remaining, -1)).toEqual(steps[0])
    reloaded.forgetNavOrder()
    expect(await reloaded.rememberedNeighbor(combat, remaining, 1)).toBeNull()
  })
})

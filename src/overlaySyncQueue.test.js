import { describe, expect, it, vi } from 'vitest'
import { createOverlaySyncQueue } from './overlaySyncQueue.js'

function gatedRun() {
  const gates = []
  const run = vi.fn(
    () =>
      new Promise((resolve, reject) => {
        gates.push({ resolve, reject })
      })
  )
  return { run, gates }
}

const flush = () => new Promise((r) => setTimeout(r, 0))

describe('createOverlaySyncQueue', () => {
  it('fasst Anfragen waehrend eines Laufs zu genau einem Folgelauf zusammen', async () => {
    const { run, gates } = gatedRun()
    const queue = createOverlaySyncQueue(run, () => {})
    queue.request()
    queue.request()
    queue.request()
    expect(run).toHaveBeenCalledTimes(1)
    gates[0].resolve()
    await flush()
    expect(run).toHaveBeenCalledTimes(2)
    gates[1].resolve()
    await flush()
    expect(run).toHaveBeenCalledTimes(2)
  })

  it('meldet Fehler und arbeitet danach weiter', async () => {
    const { run, gates } = gatedRun()
    const onError = vi.fn()
    const queue = createOverlaySyncQueue(run, onError)
    queue.request()
    gates[0].reject(new Error('offline'))
    await flush()
    expect(onError).toHaveBeenCalledTimes(1)
    queue.request()
    expect(run).toHaveBeenCalledTimes(2)
  })

  it('stop wartet den laufenden Lauf ab und verwirft weitere', async () => {
    const { run, gates } = gatedRun()
    const queue = createOverlaySyncQueue(run, () => {})
    queue.request()
    queue.request()
    let stopped = false
    const done = queue.stop().then(() => {
      stopped = true
    })
    await flush()
    expect(stopped).toBe(false)
    gates[0].resolve()
    await done
    queue.request()
    expect(run).toHaveBeenCalledTimes(1)
  })
})

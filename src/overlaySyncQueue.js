/**
 * Serialisiert asynchrone Overlay-Laeufe: hoechstens einer laeuft, Anfragen
 * waehrenddessen werden zu genau einem Folgelauf zusammengefasst.
 *
 * @param {() => Promise<unknown>} run liest den jeweils neuesten Stand selbst
 * @param {(err: unknown) => void} onError
 */
export function createOverlaySyncQueue(run, onError) {
  let pending = false
  let stopped = false
  /** @type {Promise<void> | null} */
  let running = null

  const drain = async () => {
    while (pending && !stopped) {
      pending = false
      try {
        await run()
      } catch (err) {
        onError(err)
      }
    }
    running = null
  }

  return {
    request() {
      if (stopped) return
      pending = true
      if (!running) running = drain()
    },
    /** Verwirft Wartendes; erfuellt sich, sobald der laufende Lauf fertig ist. */
    stop() {
      stopped = true
      pending = false
      return running ?? Promise.resolve()
    },
  }
}

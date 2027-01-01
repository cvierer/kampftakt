// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { alignTopByTransform } from './heroExpandDom.js'

/** Element, dessen Messung die eigene Verschiebung enthält (wie im Browser). */
function box(layoutTop, height = 30) {
  const el = document.createElement('div')
  el.getBoundingClientRect = () => {
    const y = Number(/-?[\d.]+/.exec(el.style.transform)?.[0]) || 0
    return { top: layoutTop + y, height }
  }
  return el
}

describe('alignTopByTransform', () => {
  it('bleibt bei wiederholtem Messen stabil', () => {
    const el = box(55)
    for (let i = 0; i < 3; i++) alignTopByTransform(el, box(42))
    expect(el.style.transform).toBe('translateY(-13px)')
  })

  it('holt ein weit verschobenes Element zurück', () => {
    const el = box(55)
    el.style.transform = 'translateY(-500px)'
    alignTopByTransform(el, box(54))
    expect(el.style.transform).toBe('translateY(-1px)')
  })

  it('verwirft Abstände über die Elementhöhe hinaus', () => {
    const el = box(55)
    el.style.transform = 'translateY(-13px)'
    alignTopByTransform(el, box(600))
    expect(el.style.transform).toBe('')
  })
})

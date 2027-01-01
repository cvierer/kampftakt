// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'

vi.mock('@owlbear-rodeo/sdk', () => ({
  default: { isAvailable: false, onReady: () => {} },
  isImage: () => false,
  isLabel: () => false,
}))

import { isPointInZone } from './modZoneGeometry.js'
import { mountZoneEditor } from './zoneEditor.js'

const shape = (shapeType, extra) => ({
  id: 'zone',
  type: 'SHAPE',
  shapeType,
  position: { x: 100, y: 100 },
  width: 200,
  height: 100,
  scale: { x: 1, y: 1 },
  rotation: 0,
  metadata: {},
  ...extra,
})

describe('Zonen-Geometrie', () => {
  const inside = (x, y, zone) => isPointInZone({ x, y }, zone)

  it('Rechteck zählt ab der linken oberen Ecke', () => {
    const rect = shape('RECTANGLE')
    expect(inside(100, 100, rect)).toBe(true)
    expect(inside(300, 200, rect)).toBe(true)
    expect(inside(99, 150, rect)).toBe(false)
  })

  it('Kreis liegt um die Position', () => {
    const circle = shape('CIRCLE')
    expect(inside(199, 100, circle)).toBe(true)
    expect(inside(180, 140, circle)).toBe(false)
  })

  it('berücksichtigt Drehung und Skalierung', () => {
    expect(inside(50, 200, shape('RECTANGLE', { rotation: 90 }))).toBe(true)
    expect(inside(450, 150, shape('RECTANGLE', { scale: { x: 2, y: 1 } }))).toBe(true)
  })

  it('andere Formen zählen nicht', () => {
    expect(inside(100, 100, shape('TRIANGLE'))).toBe(false)
  })
})

describe('Zonen-Fenster', () => {
  const config = { name: '', on: true, derive: false, chipColor: null, groups: [], mods: [] }
  const mount = (extra) => {
    const host = document.createElement('div')
    const onSave = vi.fn()
    mountZoneEditor(host, {
      config: { ...config, ...extra },
      onSave,
      onRemove: () => {},
      onClose: () => {},
    })
    return { host, onSave, q: (s) => host.querySelector(s) }
  }

  it('speichert Name, Ziel und Werte', () => {
    const { q, onSave, host } = mount()
    q('.kampf-zone__name').value = 'Sumpf'
    host.querySelectorAll('.kampf-mod-target__btn')[2].click()
    q('select').value = 'mu'
    q('.init-hero-ex__mod-pop__inp--num-delta').value = '-2'
    q('.kampf-zone__save').click()
    expect(onSave).toHaveBeenCalledWith({
      name: 'Sumpf',
      on: true,
      derive: false,
      chipColor: null,
      groups: [2],
      mods: [{ field: 'mu', delta: -2, absolute: false }],
    })
  })

  it('speichert Dauer, Aufsummieren und Ableiten', () => {
    const { q, onSave } = mount()
    q('select').value = 'mu'
    q('.init-hero-ex__mod-pop__inp--num-delta').value = '-1'
    q('.init-hero-ex__mod-pop__inp--num-dur').value = '3'
    q('.init-hero-ex__mod-pop__acc-round').click()
    q('.init-hero-ex__derived-none, .init-hero-ex__mod-pop__derived-chk').click()
    q('.kampf-zone__save').click()
    expect(onSave.mock.calls[0][0]).toMatchObject({
      derive: true,
      mods: [{ field: 'mu', delta: -1, absolute: false, duration: 3, accrual: 'round' }],
    })
  })

  it('zeigt gespeicherte Werte und mahnt unvollständige Zeilen an', () => {
    const { q, onSave } = mount({ mods: [{ field: 'mu', delta: 10, absolute: true }] })
    expect(q('.init-hero-ex__mod-pop__inp--num-delta').value).toBe('10')
    expect(q('.init-hero-ex__mod-pop__inp--num-dur').value).toBe('')
    q('.init-hero-ex__mod-pop__inp--num-delta').value = ''
    q('.kampf-zone__save').click()
    expect(onSave).not.toHaveBeenCalled()
    expect(q('.kampf-zone__error').hidden).toBe(false)
  })
})

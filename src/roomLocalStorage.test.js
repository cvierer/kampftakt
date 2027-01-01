// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ room: { id: 'r1' } }))
vi.mock('@owlbear-rodeo/sdk', () => ({ default: env }))

import { markRoundStarted, wasRoundStarted } from './navProgress.js'

beforeEach(() => {
  localStorage.clear()
  env.room.id = 'r1'
})

describe('Kampffortschritt je Raum', () => {
  it('Räume stören sich nicht', () => {
    markRoundStarted(3)
    env.room.id = 'r2'
    expect(wasRoundStarted(1)).toBe(false)
    env.room.id = 'r1'
    expect(wasRoundStarted(3)).toBe(true)
  })

  it('übernimmt den bisherigen Stand nur in einen Raum', () => {
    localStorage.setItem('vierp_nav_progress_v1', JSON.stringify({ round: 2, done: [] }))
    expect(wasRoundStarted(2)).toBe(true)
    markRoundStarted(3)
    env.room.id = 'r2'
    expect(wasRoundStarted(1)).toBe(false)
  })
})

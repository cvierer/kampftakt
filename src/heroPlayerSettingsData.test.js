import { describe, expect, it } from 'vitest'
import { isPaAtSwordBlocked } from './heroPlayerSettingsData.js'
import { cycleKrPrimarySlotKindRespectingLocks, isKrPrimarySwordLocked } from './krCounters.js'

const meta = (extra = {}) => ({
  heroPaAtAllowed: false,
  initiative: '15',
  phases: {
    links: [
      { id: 'zao', parentId: null, offset: 8 },
      { id: 'zat', parentId: null, offset: 4, heroExtra: 'ang' },
    ],
  },
  ...extra,
})

describe('PA→AT-Sperre', () => {
  it('sperrt nur das reguläre 2.AO', () => {
    expect(isPaAtSwordBlocked(meta(), 'zao')).toBe(true)
    expect(isPaAtSwordBlocked(meta(), 'zat')).toBe(false)
    expect(isPaAtSwordBlocked(meta(), null)).toBe(false)
    expect(isPaAtSwordBlocked(meta({ heroPaAtAllowed: undefined }), 'zao')).toBe(false)
  })

  it('ab 2 Aktionsladungen keine Sperre', () => {
    const two = meta({ heroActionPoolAng: 2, heroActionPoolAbw: 0, heroActionPoolMax: 2 })
    expect(isPaAtSwordBlocked(two, 'zao')).toBe(false)
  })

  it.each([
    ['next', 'uo', 'sra'],
    ['prev', 'sra', 'uo'],
  ])('Pfeil %s überspringt das Schwert: %s → %s', (dir, from, to) => {
    const locked = isKrPrimarySwordLocked(meta(), 'zao')
    expect(cycleKrPrimarySlotKindRespectingLocks(from, dir, { iniLocked: locked })).toBe(to)
  })
})

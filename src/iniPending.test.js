// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({
  combat: { started: true, round: 1 },
  gm: true,
  updateItems: null,
}))

vi.mock('@owlbear-rodeo/sdk', () => ({
  default: { scene: { items: { updateItems: (...a) => env.updateItems(...a) } } },
  isImage: () => false,
  isLabel: () => false,
}))
vi.mock('./combatRoom.js', async (importOriginal) => ({
  ...(await importOriginal()),
  getCombat: () => env.combat,
}))
vi.mock('./editAccess.js', () => ({
  isGmSync: () => env.gm,
  canEditSceneItem: (item) => env.gm || item?.createdUserId === 'me',
}))

import {
  applyPendingIniToMeta,
  markIniCalcBase,
  pendingIniChange,
  syncIniPendingMarks,
} from './iniPending.js'
import { TRACKER_ITEM_META_KEY } from './participants.js'

/** IB 11 − BE 2 + W6 4 = 13 */
function hero(initiative = '13') {
  const m = { initiative, heroExIb: '11', heroExBe: '2', heroExW6: '4' }
  markIniCalcBase(m)
  return m
}

const item = (id, meta, createdUserId = 'me') => ({
  id,
  createdUserId,
  metadata: { [TRACKER_ITEM_META_KEY]: meta },
})

function row(dataset, value) {
  const li = document.createElement('li')
  li.className = 'init-row'
  Object.assign(li.dataset, dataset)
  li.innerHTML = '<div class="init-row-main"><input class="init-row-init"></div>'
  li.querySelector('input').value = value
  return li
}

beforeEach(() => {
  env.combat = { started: true, round: 1 }
  env.gm = true
  env.updateItems = vi.fn(async () => {})
})

describe('offene INI-Änderung', () => {
  it('von Hand gesetzte INI allein ist keine Änderung', () => {
    expect(pendingIniChange(hero('8'))).toBeNull()
  })

  it('verrechnet nur die Differenz und ist danach erledigt', () => {
    const m = hero('8')
    m.heroExBe = '4'
    expect(pendingIniChange(m)).toMatchObject({ from: 8, to: 6 })
    expect(applyPendingIniToMeta(m)).toBe(true)
    expect(m.initiative).toBe('6')
    expect(pendingIniChange(m)).toBeNull()
    expect(applyPendingIniToMeta(m)).toBe(false)
  })

  it('verschwindet, wenn der Wert zurückgestellt wird', () => {
    const m = hero()
    m.heroExBe = '5'
    m.heroExBe = '2'
    expect(pendingIniChange(m)).toBeNull()
  })

  it('ohne vollständige Werte oder ohne Merker passiert nichts', () => {
    const m = hero()
    m.heroExBe = ''
    expect(pendingIniChange(m)).toBeNull()
    expect(pendingIniChange({ initiative: '8', heroExIb: '11' })).toBeNull()
  })
})

describe('„!“ am INI-Feld', () => {
  const list = (...rows) => {
    const ul = document.createElement('ul')
    ul.append(...rows)
    return ul
  }
  const changed = () => ({ ...hero(), heroExBe: '5' })
  const marks = (ul) => [...ul.querySelectorAll('.init-row-ini-pending')]

  it('steht an Helden- und 2.AO-Zeile, ein Klick verrechnet den Helden', () => {
    const ul = list(
      row({ itemId: 'a' }, '13'),
      row({ phaseOwnerId: 'a', phaseLinkId: 'zao' }, '5')
    )
    syncIniPendingMarks(ul, [item('a', changed())])
    expect(marks(ul).map((b) => b.title)).toEqual([
      expect.stringContaining('13 → 10'),
      expect.stringContaining('5 → 2'),
    ])
    marks(ul)[1].click()
    expect(env.updateItems).toHaveBeenCalledWith(['a'], expect.any(Function))
  })

  it('wird bei erneutem Abgleich nicht verdoppelt und wieder entfernt', () => {
    const ul = list(row({ itemId: 'a' }, '13'))
    syncIniPendingMarks(ul, [item('a', changed())])
    syncIniPendingMarks(ul, [item('a', changed())])
    expect(marks(ul)).toHaveLength(1)
    syncIniPendingMarks(ul, [item('a', hero())])
    expect(marks(ul)).toHaveLength(0)
  })

  it('Spieler: nur am eigenen Helden und nicht anklickbar', () => {
    env.gm = false
    const ul = list(row({ itemId: 'a' }, '13'), row({ itemId: 'foe' }, '13'))
    syncIniPendingMarks(ul, [item('a', changed()), item('foe', changed(), 'gm')])
    expect(marks(ul).map((b) => [b.dataset.ownerId, b.disabled])).toEqual([['a', true]])
  })

  it('außerhalb des Kampfes kein „!“', () => {
    env.combat = { started: false, round: 1 }
    const ul = list(row({ itemId: 'a' }, '13'))
    syncIniPendingMarks(ul, [item('a', changed())])
    expect(marks(ul)).toHaveLength(0)
  })
})

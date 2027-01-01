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
  balanceIniInMeta,
  iniMismatch,
  markIniCalcBase,
  pendingIniChange,
  syncIniPendingMarks,
} from './iniPending.js'
import { TRACKER_ITEM_META_KEY } from './participants.js'
import { resetHeroModsInMeta } from './heroModCombat.js'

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

describe('INI-Ausgleich', () => {
  const balance = (m) =>
    (m.heroExMods ?? []).filter((x) => x.bundleId === 'ini-ausgleich')

  it('legt einen IB-Mod an, ohne die INI zu ändern', () => {
    const m = hero('16')
    expect(iniMismatch(m)).toMatchObject({ calc: 13, diff: 3 })
    expect(balanceIniInMeta(m)).toBe(true)
    expect(balance(m)).toMatchObject([{ field: 'ib', delta: 3, permanent: true }])
    expect(m.initiative).toBe('16')
    expect(iniMismatch(m)).toBeNull()
    expect(pendingIniChange(m)).toBeNull()
  })

  it('ändert den vorhandenen Mod und entfernt ihn bei Differenz 0', () => {
    const m = hero('16')
    balanceIniInMeta(m)
    const id = balance(m)[0].id
    m.initiative = '10'
    balanceIniInMeta(m)
    expect(balance(m)).toMatchObject([{ id, delta: -3 }])
    m.initiative = '13'
    balanceIniInMeta(m)
    expect(m.heroExMods).toBeUndefined()
    expect(pendingIniChange(m)).toBeNull()
  })

  it('wirkt auch bei IB in der Schreibweise a+b', () => {
    const m = { ...hero('16'), heroExIb: '9+2' }
    balanceIniInMeta(m)
    expect(iniMismatch(m)).toBeNull()
  })

  it('ignoriert Nachkommastellen', () => {
    expect(iniMismatch(hero('13.5'))).toBeNull()
  })

  it('endet mit dem Kampf, danach fällt der Anteil aus der INI', () => {
    const m = hero('16')
    balanceIniInMeta(m)
    resetHeroModsInMeta(m, { removeTimed: true })
    expect(m.heroExMods).toBeUndefined()
    applyPendingIniToMeta(m)
    expect(m.initiative).toBe('13')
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

  it('nennt beim Überfahren die INI jeder Aktion nach der Änderung', () => {
    const phases = {
      links: [
        { id: 'zao', parentId: null, offset: 8 },
        { id: 'dritte', parentId: 'zao', offset: 1 },
        { id: 'zat', parentId: null, offset: 4, heroExtra: 'ang' },
      ],
    }
    const ul = list(row({ itemId: 'a' }, '13'))
    syncIniPendingMarks(ul, [item('a', { ...changed(), phases })])
    expect(marks(ul)[0].title.split('\n').slice(1)).toEqual([
      '1. INI 10',
      '2. INI 2',
      '3. INI 1',
    ])
    /* Orange: die INI bleibt, also gelten die eingetragenen Werte. */
    syncIniPendingMarks(ul, [item('a', { ...hero('16'), phases })])
    expect(marks(ul)[0].title.split('\n').slice(1)).toEqual([
      '1. INI 16',
      '2. INI 8',
      '3. INI 7',
    ])
  })

  it('orange bei unpassender INI, nur die SL kann klicken', () => {
    const ul = list(row({ itemId: 'a' }, '16'))
    syncIniPendingMarks(ul, [item('a', hero('16'))])
    const [mark] = marks(ul)
    expect(mark.classList.contains('init-row-ini-pending--balance')).toBe(true)
    expect(mark.title).toContain('IB +3')
    mark.click()
    expect(env.updateItems).toHaveBeenCalledWith(['a'], expect.any(Function))
    env.gm = false
    syncIniPendingMarks(ul, [item('a', hero('16'))])
    expect(marks(ul)[0].disabled).toBe(true)
  })

  it('außerhalb des Kampfes kein „!“', () => {
    env.combat = { started: false, round: 1 }
    const ul = list(row({ itemId: 'a' }, '13'))
    syncIniPendingMarks(ul, [item('a', changed())])
    expect(marks(ul)).toHaveLength(0)
  })
})

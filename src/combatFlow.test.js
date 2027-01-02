import { beforeEach, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => {
  const state = { items: [], room: {}, failItemWrites: false, notices: [] }
  const clone = (v) => structuredClone(v)
  const sdk = {
    notification: { show: async (text) => void state.notices.push(text) },
    player: {
      getRole: async () => 'GM',
      getId: async () => 'gm',
      onChange: () => () => {},
    },
    room: {
      getMetadata: async () => clone(state.room),
      setMetadata: async (patch) => {
        const next = JSON.stringify({ ...state.room, ...patch })
        if (next.length > 16384) throw new Error('room metadata over 16 kB')
        Object.assign(state.room, clone(patch))
      },
    },
    scene: {
      items: {
        getItems: async (filter) => {
          const all = clone(state.items)
          if (Array.isArray(filter)) return all.filter((i) => filter.includes(i.id))
          return filter ? all.filter(filter) : all
        },
        updateItems: async (ids, fn) => {
          if (state.failItemWrites) throw new Error('timeout')
          const wanted = ids.map((x) => (typeof x === 'string' ? x : x.id))
          const drafts = clone(state.items.filter((i) => wanted.includes(i.id)))
          fn(drafts)
          state.items = state.items.map((i) => drafts.find((d) => d.id === i.id) || i)
        },
      },
    },
  }
  return { state, sdk }
})

vi.mock('@owlbear-rodeo/sdk', () => ({ default: env.sdk, isImage: () => false, isLabel: () => false }))
vi.mock('./heroActionLabel.js', () => ({ scheduleTurnActionMapRefresh: () => {} }))

import { rawActionStamps } from './actionStampStore.js'
import { initEditAccess } from './editAccess.js'
import { extraActionAllowed } from './extraActionGate.js'
import { getCombat, patchCombat } from './combatRoom.js'
import { setupCombatControls } from './combatControls.js'
import {
  applyCombatStartDefaultsToMeta,
  DEFAULT_TRACKER_KR_COUNTERS,
  patchKrCyclePrimarySlotKind,
  patchKrStepPrimarySlotKind,
  patchKrStampAbwFromCharge,
  patchKrStampParadeExtraFromCharge,
  patchKrTransferAbwToPrimary,
  patchKrTransferAbwToZaoPrimary,
  undoKrActionStamp,
} from './krCounters.js'
import { marksFromChargeValue } from './krDigit.js'
import { cancelLh, startOrCancelLh } from './lhEngine.js'
import { runLongHandlungAfterCombatUpdate } from './longHandlung.js'
import { patchRoomSettings } from './roomSettings.js'
import { TRACKER_ITEM_META_KEY } from './participants.js'
import { forgetNavOrder } from './navOrderMemory.js'
import { MANUAL_INI_TIE_OVERRIDE_KEY } from './manualIniTieOverrides.js'
import { cleanupRoomOrderData, warnIfRoomNearlyFull } from './roomStorage.js'
import { shieldPaPenaltyValue } from './shieldPaPenalty.js'
import { starChainNumber } from './starChain.js'

const handlers = {}
const button = (name) => ({
  addEventListener: (_type, fn) => {
    handlers[name] = fn
  },
  setAttribute: () => {},
})

const meta = (id) => env.state.items.find((i) => i.id === id).metadata[TRACKER_ITEM_META_KEY]
const stamps = () => rawActionStamps(env.state.room).entries
const marks = (field, id = 'A') => marksFromChargeValue(meta(id)[field])
const wait = () => new Promise((r) => setTimeout(r, 20))

async function step(name) {
  handlers[name]()
  await wait()
  await runLongHandlungAfterCombatUpdate(env.state.items, [])
  await wait()
}

async function startCombat(ini = 12) {
  env.state.items = [['A', ini], ['B', 6]].map(([id, value]) => ({
    id,
    name: id,
    createdUserId: 'gm',
    visible: true,
    metadata: {
      [TRACKER_ITEM_META_KEY]: { initiative: String(value), ...DEFAULT_TRACKER_KR_COUNTERS },
    },
  }))
  env.state.room = {}
  await patchCombat({ started: false, round: 1, currentItemId: null, currentPhaseLinkId: null })
  await step('toggle')
  await step('next')
}

async function startLh(actions, commitIni = 12) {
  await patchKrCyclePrimarySlotKind('A', 'lh')
  await startOrCancelLh('A', String(actions), { commitIni })
  await wait()
}

const parry = () =>
  patchKrStampAbwFromCharge('A', { stampAnchor: { rowId: 'A', phaseLinkId: null } })
const secondActionId = () =>
  meta('A').phases.links.find((l) => !l.heroExtra && l.lhEnd !== true).id

async function untilLhDone() {
  for (let i = 0; i < 20 && meta('A').lhMax > 0; i++) await step('next')
}

beforeEach(async () => {
  vi.stubGlobal('document', { addEventListener: () => {}, removeEventListener: () => {} })
  await initEditAccess()
  await setupCombatControls({
    querySelector: (selector) =>
      ({
        '[data-combat-toggle]': button('toggle'),
        '[data-combat-next]': button('next'),
        '[data-combat-prev]': button('prev'),
      })[selector] ?? null,
  })
})

describe('L.H. im Kampfablauf', () => {
  it('sperrt die Parade, solange sie läuft', async () => {
    await startCombat()
    await startLh(3)
    expect(await parry()).toBe(false)
    expect(marks('krAbw')).toBe(1)
  })

  it('1 Aktion: endet an der 1. Aktion, Angriff verbraucht, eine Parade bleibt', async () => {
    await startCombat()
    await startLh(1)
    await step('next')
    expect(meta('A').lhMax).toBe(0)
    expect(marks('krAng')).toBe(0)
    expect(await parry()).toBe(true)
    expect(await patchKrTransferAbwToZaoPrimary('A', secondActionId(), 'ang')).toBe(false)
    expect(await patchKrTransferAbwToPrimary('A', 'ang')).toBeFalsy()
  })

  it('1 Aktion: die verbleibende Aktion kann an INI−8 angreifen statt zu parieren', async () => {
    await startCombat()
    await startLh(1)
    await step('next')
    expect(await patchKrTransferAbwToZaoPrimary('A', secondActionId(), 'ang')).toBe(true)
    expect(await parry()).toBe(false)
  })

  it('2 Aktionen: endet an INI−8, danach weder Parade noch Umwandeln', async () => {
    await startCombat()
    await startLh(2)
    await untilLhDone()
    expect(getCombat().round).toBe(1)
    expect(meta('A').lhMax).toBe(0)
    expect(await parry()).toBe(false)
    expect(await patchKrTransferAbwToZaoPrimary('A', secondActionId(), 'ang')).toBe(false)
    expect(await patchKrTransferAbwToPrimary('A', 'ang')).toBeFalsy()
  })

  it.each([3, 4])('%i Aktionen: endet in Runde 2, ab Runde 3 ist alles normal', async (n) => {
    await startCombat()
    await startLh(n)
    await untilLhDone()
    expect(getCombat().round).toBe(2)
    expect(await parry()).toBe(n === 3)
    for (let i = 0; i < 20 && getCombat().round < 3; i++) await step('next')
    await step('next')
    expect(meta('A').lhMax).toBe(0)
    expect(marks('krAbw')).toBe(1)
    expect(await parry()).toBe(true)
  })

  it('Abbruch im eigenen Zug gibt beide Aktionen zurück', async () => {
    await startCombat()
    await startLh(3)
    await cancelLh('A')
    expect(marks('krAng')).toBe(1)
    expect(await parry()).toBe(true)
  })

  it('Abbruch nach dem eigenen Zug gibt nur die zweite Aktion frei', async () => {
    await startCombat()
    await startLh(3)
    await step('next')
    await cancelLh('A')
    expect(marks('krAng')).toBe(0)
    expect(await parry()).toBe(true)
  })

  it('Ansage zu Rundenbeginn endet zur selben Zeit wie im eigenen Zug', async () => {
    await startCombat()
    await step('prev')
    await startLh(2, Number.POSITIVE_INFINITY)
    await untilLhDone()
    expect(getCombat().round).toBe(1)
  })

  it('Zurück und erneut Weiter stempelt den Abschluss nicht doppelt', async () => {
    await startCombat()
    await startLh(1)
    await step('next')
    await step('prev')
    await step('next')
    expect(stamps().filter((e) => e.itemId === 'A')).toHaveLength(1)
  })
})

async function startFighters(list) {
  env.state.items = list.map(([id, ini]) => ({
    id,
    name: id,
    createdUserId: 'gm',
    visible: true,
    metadata: {
      [TRACKER_ITEM_META_KEY]: { initiative: String(ini), ...DEFAULT_TRACKER_KR_COUNTERS },
    },
  }))
  env.state.room = {}
  await patchRoomSettings((s) => s)
  await patchCombat({ started: false, round: 1, currentItemId: null, currentPhaseLinkId: null })
  await step('toggle')
  await step('next')
}

const four = [['A', 15], ['B', 12], ['C', 10], ['D', 5]]

describe('Navigation bei Änderungen an der aktiven Zeile', () => {
  it('aktiver Kämpfer wird entfernt: weiter beim nächsten', async () => {
    await startFighters(four)
    env.state.items = env.state.items.filter((i) => i.id !== 'A')
    await step('next')
    expect(getCombat().currentItemId).toBe('B')
  })

  it('aktive INI sinkt: niemand wird übersprungen', async () => {
    await startFighters(four)
    meta('A').initiative = '9'
    await step('next')
    expect(getCombat().currentItemId).toBe('B')
    await step('next')
    expect(getCombat().currentItemId).toBe('C')
  })

  it('die nächste Runde erreicht wieder die Kämpfer', async () => {
    await startFighters([['A', 15], ['B', 12]])
    const seen = []
    for (let i = 0; i < 12; i++) {
      await step('next')
      seen.push(getCombat().round + ':' + getCombat().currentItemId)
    }
    expect(seen).toContain('2:A')
  })

  it('gleiche INI: das umgewandelte 2.AO kommt nach der regulären Aktion', async () => {
    await startFighters([['A', 14], ['B', 6]])
    await step('next')
    expect(getCombat().currentItemId).toBe('B')
    await step('next')
    expect(getCombat().currentItemId).toBe('A')
    expect(getCombat().currentPhaseLinkId).not.toBeNull()
  })
})

describe('Umwandeln nach der eigenen Aktion (freies Umwandeln)', () => {
  it('der obere Pfeil füllt das 2.AO und lädt den Angriff nicht wieder auf', async () => {
    await startFighters([['A', 15], ['B', 12]])
    meta('A').convertAnytimeEnabled = true
    await step('next')
    expect(await patchKrTransferAbwToPrimary('A', 'ang')).toBe(true)
    expect(marks('krAng')).toBe(0)
    expect(meta('A').krZaoSlots[secondActionId()]).toMatchObject({ kind: 'ang', marks: 1 })
  })

  it('unter INI 8 gibt es keinen zweiten Angriff', async () => {
    await startFighters([['A', 7], ['B', 6]])
    meta('A').convertAnytimeEnabled = true
    await step('next')
    expect(await patchKrTransferAbwToPrimary('A', 'ang')).toBeFalsy()
    expect(marks('krAbw')).toBe(1)
  })
})

describe('L.H. unterhalb von INI 8', () => {
  it('INI 7 hat zwei Aktionen je Runde, die zweite am Rundenende', async () => {
    await startCombat(7)
    await startLh(2, 7)
    await untilLhDone()
    expect(meta('A').lhMax).toBe(0)
    expect(getCombat().round).toBe(1)
  })
})

describe('Speichern der Stempel', () => {
  const parryFor = (id) =>
    patchKrStampAbwFromCharge(id, { stampAnchor: { rowId: id, phaseLinkId: null } })

  it('gleichzeitige Paraden behalten beide Stempel', async () => {
    await startFighters([['A', 15], ['B', 12], ['C', 10]])
    await Promise.all([parryFor('B'), parryFor('C')])
    const parried = stamps().filter((e) => e.field === 'krAbw').map((e) => e.itemId)
    expect(parried.sort()).toEqual(['B', 'C'])
  })

  it('24 Kämpfer mit Angriff und Parade passen in die Raumdaten', async () => {
    const ids = Array.from({ length: 24 }, () => crypto.randomUUID())
    await startFighters(ids.map((id, i) => [id, 40 - i]))
    for (let i = 0; i < 48; i++) await step('next')
    for (const id of ids) expect(await parryFor(id)).toBe(true)
    expect(stamps().length).toBeGreaterThanOrEqual(48)
  })

  it('voller Speicher: die Parade bleibt verfügbar', async () => {
    await startFighters([['A', 15], ['B', 12]])
    env.state.room.filler = 'x'.repeat(16384 - JSON.stringify(env.state.room).length - 20)
    expect(await parryFor('B')).toBe(false)
    expect(marks('krAbw', 'B')).toBe(1)
  })
})

describe('Randfälle', () => {
  it('das aktive 2.AO fällt weg (INI unter 8): weiter beim nächsten', async () => {
    await startFighters([['A', 15], ['B', 5]])
    await step('next')
    expect(getCombat().currentPhaseLinkId).not.toBeNull()
    meta('A').initiative = '6'
    await step('next')
    expect(getCombat().currentItemId).toBe('B')
  })

  it('die nach der L.H. verbleibende Parade ist nicht erschwert', async () => {
    await startCombat()
    await startLh(1)
    await step('next')
    expect(shieldPaPenaltyValue(meta('A'))).toBe(0)
  })

  it('L.H.-Stempel entfernen gibt keine verbrauchte Aktion zurück', async () => {
    await startCombat()
    await startLh(2)
    await untilLhDone()
    await undoKrActionStamp(stamps().find((e) => e.field === 'krLhAction').id)
    expect(marks('krAng')).toBe(0)
    expect(await parry()).toBe(false)
  })
})

describe('Zusatzaktion und L.H.', () => {
  const zat = () => meta('A').phases.links.find((l) => l.heroExtra === 'ang').id
  const zatCharged = () => meta('A').krZaoSlots[zat()].marks === 1
  const allowed = () => extraActionAllowed(meta('A'), getCombat().round)
  const onZat = () => getCombat().currentPhaseLinkId === zat()

  async function startWithZat(extra = {}) {
    env.state.items = [['A', 12], ['B', 6]].map(([id, value]) => ({
      id,
      name: id,
      createdUserId: 'gm',
      visible: true,
      metadata: {
        [TRACKER_ITEM_META_KEY]: {
          initiative: String(value),
          ...DEFAULT_TRACKER_KR_COUNTERS,
          ...(id === 'A' ? { heroExtraAngCount: 1, ...extra } : {}),
        },
      },
    }))
    env.state.room = {}
    await patchCombat({ started: false, round: 1, currentItemId: null, currentPhaseLinkId: null })
    await step('toggle')
    await step('next')
  }

  /** Vom eigenen Zug bis hinter die z.AT. */
  async function passZat() {
    for (let i = 0; i < 6 && !onZat(); i++) await step('next')
    await step('next')
  }

  it.each([
    ['ang', true],
    ['uo', true],
    ['sra', false],
    ['lh', false],
  ])('L.H. endet mit der 1. Aktion, 2.AO %s: erlaubt %s', async (kind, expected) => {
    await startWithZat()
    await startLh(1)
    await step('next')
    if (kind !== 'uo') {
      await patchKrCyclePrimarySlotKind('A', kind, { linkId: secondActionId() })
      expect(meta('A').krZaoSlots[secondActionId()].kind).toBe(kind)
    }
    expect(allowed()).toBe(expected)
    await passZat()
    expect(zatCharged()).toBe(!expected)
  })

  it('L.H. mit beiden Aktionen sperrt die z.AT', async () => {
    await startWithZat()
    await startLh(2)
    expect(allowed()).toBe(false)
    await passZat()
    expect(zatCharged()).toBe(true)
  })

  it('in der Runde davor verbrauchte z.AT ist auch während einer L.H. wieder geladen', async () => {
    await startWithZat()
    await passZat()
    expect(zatCharged()).toBe(false)
    for (let i = 0; i < 6 && !meta('A').phases.links.some((l) => l.id === getCombat().currentPhaseLinkId && !l.heroExtra); i++) {
      await step('next')
    }
    await patchKrCyclePrimarySlotKind('A', 'lh', { linkId: secondActionId() })
    await startOrCancelLh('A', '2', { commitIni: 4 })
    for (let i = 0; i < 8 && getCombat().round < 2; i++) await step('next')
    await step('next')
    expect(getCombat()).toMatchObject({ round: 2, currentItemId: 'A' })
    expect(meta('A').lhMax).toBeGreaterThan(0)
    expect(zatCharged()).toBe(true)
    expect(allowed()).toBe(true)
    await passZat()
    expect(zatCharged()).toBe(false)
  })

  it('Zusatzparade: nach der L.H. nur ohne Stern am 2.AO', async () => {
    await startWithZat({ heroExtraParCount: 1 })
    await startLh(1)
    await step('next')
    await patchKrCyclePrimarySlotKind('A', 'sra', { linkId: secondActionId() })
    meta('A').krAbw = 1
    meta('A').krParadeExtra = 0
    await patchKrStampParadeExtraFromCharge('A', { paradeExtraSlot: 0 })
    expect(stamps().some((e) => e.paradeExtra)).toBe(false)
  })
})

describe('Offene INI-Änderung', () => {
  it('wird erst zu Beginn der nächsten Kampfrunde verrechnet', async () => {
    await startFighters(four)
    Object.assign(meta('A'), { heroExIb: '11', heroExBe: '4', heroExW6: '4', iniCalcBase: 13 })
    await step('next')
    expect(meta('A').initiative).toBe('15')
    for (let i = 0; i < 20 && getCombat().round < 2; i++) await step('next')
    expect(getCombat().round).toBe(2)
    expect(meta('A').initiative).toBe('13')
    expect(meta('A').iniCalcBase).toBe(11)
  })

  it('aus der Zeit vor dem Kampf wird beim Kampfstart verrechnet', async () => {
    await startFighters(four)
    await patchCombat({ started: false, round: 1, currentItemId: null, currentPhaseLinkId: null })
    Object.assign(meta('A'), { heroExIb: '11', heroExBe: '4', heroExW6: '4', iniCalcBase: 13 })
    await step('toggle')
    expect(meta('A').initiative).toBe('13')
  })
})
describe('Umwandeln nur in eine Richtung', () => {
  const cycle = (kind, linkId) => patchKrCyclePrimarySlotKind('A', kind, { linkId })

  it('obere Aktion zur Parade: das 2.AO bleibt leer', async () => {
    await startCombat()
    expect(await cycle('uo')).toBe(true)
    expect(await cycle('ang', secondActionId())).toBe(false)
    expect(shieldPaPenaltyValue(meta('A'))).toBe(4)
    expect(marks('krAbw')).toBe(2)
  })

  it('2.AO gefüllt: oben lässt sich erst nach dem Zurücknehmen leeren', async () => {
    await startCombat()
    expect(await cycle('ang', secondActionId())).toBe(true)
    expect(await cycle('uo')).toBe(false)
    for (let i = 0; i < 4; i++) await patchKrStepPrimarySlotKind('A', 'next')
    expect(meta('A').krFirstSlotKind ?? 'ang').not.toBe('uo')
    expect(shieldPaPenaltyValue(meta('A'))).toBe(0)
    expect(await cycle('uo', secondActionId())).toBe(true)
    expect(await cycle('uo')).toBe(true)
  })
})

describe('Absicherung gegen Hänger und Fehler', () => {
  beforeEach(() => {
    env.state.failItemWrites = false
    env.state.notices = []
  })

  it.each(['next', 'prev'])('aktive Figur weg, Reihenfolge unbekannt: %s hängt nicht', async (dir) => {
    await startCombat()
    const gone = getCombat().currentItemId
    env.state.items = env.state.items.filter((i) => i.id !== gone)
    forgetNavOrder()
    await step(dir)
    expect(getCombat().currentItemId).toContain('roundStart')
    expect(env.state.notices.join()).toContain('gibt es nicht mehr')
    await step('next')
    expect(getCombat().currentItemId).toBe('B')
  })

  it('Schreibfehler beim Rundenwechsel: Meldung, erneutes Weiter füllt auf', async () => {
    await startCombat()
    for (let i = 0; i < 20 && !getCombat().roundIntroPending; i++) await step('next')
    expect(getCombat().roundIntroPending).toBe(true)
    for (const item of env.state.items) item.metadata[TRACKER_ITEM_META_KEY].krAbw = 0

    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    env.state.failItemWrites = true
    await step('next')
    env.state.failItemWrites = false
    log.mockRestore()
    expect(getCombat()).toMatchObject({ round: 1, roundIntroPending: true })
    expect(env.state.notices.join()).toContain('Nicht gespeichert')

    await step('next')
    expect(getCombat().round).toBe(2)
    expect(marks('krAbw')).toBe(1)
  })

  it('warnt erst bei knappem Raumspeicher', async () => {
    env.state.room = {}
    await warnIfRoomNearlyFull()
    expect(env.state.notices).toEqual([])
    env.state.room.filler = 'x'.repeat(14300)
    await warnIfRoomNearlyFull()
    expect(env.state.notices.join()).toContain('voll')
  })

  it('Kampfende räumt Reihenfolgen weg, Gleichstände nur bei Platzmangel', async () => {
    await startCombat()
    const order = 'kampftakt.tracker/fullIniTieOrder'
    env.state.room[order] = { 12: ['token|A'] }
    env.state.room[MANUAL_INI_TIE_OVERRIDE_KEY] = ['A|B', 'A|weg']
    await cleanupRoomOrderData()
    expect(env.state.room[order]).toBeUndefined()
    expect(env.state.room[MANUAL_INI_TIE_OVERRIDE_KEY]).toEqual(['A|B', 'A|weg'])
    env.state.room.filler = 'x'.repeat(13000)
    await cleanupRoomOrderData()
    expect(env.state.room[MANUAL_INI_TIE_OVERRIDE_KEY]).toEqual(['A|B'])
  })
})

describe('Meldungen an die Spielleitung', () => {
  beforeEach(() => {
    env.state.failItemWrites = false
    env.state.notices = []
  })

  it('warnt nur einmal, mit Aufschlüsselung, und erneut bei deutlichem Anstieg', async () => {
    env.state.room = {}
    await warnIfRoomNearlyFull()
    env.state.room['fremd/daten'] = 'x'.repeat(14100)
    await warnIfRoomNearlyFull()
    await warnIfRoomNearlyFull()
    expect(env.state.notices).toHaveLength(1)
    expect(env.state.notices[0]).toContain('andere Erweiterungen 86 %')
    env.state.room['fremd/daten'] = 'x'.repeat(15200)
    await warnIfRoomNearlyFull()
    expect(env.state.notices).toHaveLength(2)
  })

  it('nennt beim Speicherfehler den Grund', async () => {
    await startCombat()
    for (let i = 0; i < 20 && !getCombat().roundIntroPending; i++) await step('next')
    env.state.notices = []
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    env.state.failItemWrites = true
    await step('next')
    env.state.failItemWrites = false
    log.mockRestore()
    expect(env.state.notices).toContain('Nicht gespeichert. Bitte erneut versuchen. (timeout)')
  })
})

describe('Sternenkette', () => {
  const number = (linkId = null) => starChainNumber(meta('A'), linkId)
  const chain = () => [number(), number(secondActionId())]
  const star = (linkId) => patchKrCyclePrimarySlotKind('A', 'sra', { linkId })
  const sword = (linkId) => patchKrCyclePrimarySlotKind('A', 'ang', { linkId })

  async function nextRound() {
    const round = getCombat().round
    for (let i = 0; i < 30 && getCombat().round === round; i++) await step('next')
  }

  it('zählt über beide Aktionen und Runden, Sterne bleiben stehen', async () => {
    await startCombat()
    await star(null)
    await star(secondActionId())
    expect(chain()).toEqual([1, 2])
    /* Stern aus dem leeren Feld nimmt wie beim Anklicken dessen Schild. */
    expect(await parry()).toBe(false)
    await nextRound()
    expect(chain()).toEqual([3, 4])
    await nextRound()
    expect(chain()).toEqual([5, 6])
    expect(await parry()).toBe(false)
  })

  it('Schwert unterbricht, der nächste Stern beginnt bei 1', async () => {
    await startCombat()
    await star(null)
    await star(secondActionId())
    await nextRound()
    await sword(secondActionId())
    expect(chain()).toEqual([3, 0])
    await nextRound()
    expect(number()).toBe(1)
    expect(number(secondActionId())).toBe(0)
  })

  it('Stern nur an der 2. Aktion setzt sich in der nächsten Runde nicht über Schwert fort', async () => {
    await startCombat()
    await star(secondActionId())
    expect(chain()).toEqual([0, 1])
    await nextRound()
    expect(chain()).toEqual([0, 1])
  })

  it('Zurück und erneut Weiter zählt nicht doppelt', async () => {
    await startCombat()
    await star(null)
    await star(secondActionId())
    await nextRound()
    await step('prev')
    await nextRound()
    expect(chain()).toEqual([3, 4])
  })

  it('abgeschaltet: keine Zahl und kein Stern bleibt stehen', async () => {
    await startCombat()
    await patchRoomSettings((s) => ({ ...s, countStarChain: false }))
    await star(null)
    await star(secondActionId())
    expect(chain()).toEqual([0, 0])
    await nextRound()
    expect(meta('A').krFirstSlotKind).toBe('ang')
    expect(meta('A').krStarChain).toBeUndefined()
    await patchRoomSettings((s) => ({ ...s, countStarChain: true }))
  })

  it('ein leeres 2. Feld unterbricht und bleibt als Parade nutzbar', async () => {
    await startCombat()
    await star(null)
    await nextRound()
    expect(number()).toBe(1)
    expect(await parry()).toBe(true)
  })

  it('Kampfende setzt die Kette zurück', async () => {
    await startCombat()
    await star(null)
    await star(secondActionId())
    await nextRound()
    expect(number()).toBe(3)
    const m = structuredClone(meta('A'))
    applyCombatStartDefaultsToMeta(m)
    expect(starChainNumber(m)).toBe(0)
    expect(m.krStarChain).toBeUndefined()
  })
})

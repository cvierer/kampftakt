// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({ meta: {}, canEdit: true, started: false }))
const updateItems = vi.hoisted(() => vi.fn())
const restoreZat = vi.hoisted(() => vi.fn(async () => {}))
const patchStamps = vi.hoisted(() => vi.fn(async () => {}))
const refreshMods = vi.hoisted(() => vi.fn(async () => {}))
vi.mock('./heroAutoMods.js', () => ({ refreshAutoBundlesForItem: refreshMods }))

vi.mock('@owlbear-rodeo/sdk', () => ({
  default: {
    scene: {
      items: {
        getItems: vi.fn(async () => [{ id: 'hero', metadata: {} }]),
        updateItems,
      },
    },
  },
}))
vi.mock('./editAccess.js', () => ({
  canEditSceneItem: vi.fn(() => state.canEdit),
}))
vi.mock('./combatRoom.js', () => ({
  getCombat: vi.fn(() => ({ started: state.started })),
  onCombatChange: vi.fn(() => () => {}),
  patchActionStamps: patchStamps,
}))
vi.mock('./krCounters.js', () => ({ patchRestoreHeroExtraZao: restoreZat }))

import {
  buildPlayerHeroSettingsPageHtml,
  mountPlayerHeroSettings,
} from './playerHeroSettings.js'
import { TRACKER_ITEM_META_KEY } from './participants.js'

updateItems.mockImplementation(async (_ids, fn) => {
  fn([{ metadata: { [TRACKER_ITEM_META_KEY]: state.meta } }])
})

function mount(meta = {}) {
  state.meta = meta
  const panel = document.createElement('div')
  panel.innerHTML = buildPlayerHeroSettingsPageHtml()
  const ui = mountPlayerHeroSettings(panel)
  ui.open({ ...meta })
  const q = (s) => panel.querySelector(`[data-player-${s}]`)
  const set = (s, value) => {
    const node = q(s)
    if (node.type === 'checkbox') node.checked = value
    else node.value = String(value)
    node.dispatchEvent(new Event('change'))
  }
  const options = (s) => [...q(s).options].map((o) => o.textContent)
  return { ui, panel, q, set, options }
}

beforeEach(() => {
  state.canEdit = true
  state.started = false
  updateItems.mockClear()
  restoreZat.mockClear()
  patchStamps.mockClear()
  refreshMods.mockClear()
})

describe('Spieler-Einstellungen: Anzeige', () => {
  it('Standard: Attacke aus, PA→AT an mit Erschwernis 4', () => {
    const { q, options } = mount()
    expect(q('zat').checked).toBe(false)
    expect(q('zat-penalty-row').hidden).toBe(true)
    expect(q('paat').checked).toBe(true)
    expect(q('paat-penalty').value).toBe('4')
    expect(options('paat-penalty')).toEqual(['0', '2', '4', '8'])
  })

  it('Zusatzattacke zeigt 0/3/6/9 mit Vorauswahl 9', () => {
    const { q, set, options } = mount()
    set('zat', true)
    expect(q('zat-penalty-row').hidden).toBe(false)
    expect(q('zat-penalty').value).toBe('9')
    expect(options('zat-penalty')).toEqual(['0', '3', '6', '9'])
  })

  it('Wert der SL bleibt sichtbar', () => {
    const { q, options } = mount({ heroExtraAngCount: 1, heroAtPenaltyZat: 5 })
    expect(q('zat-penalty').value).toBe('5')
    expect(options('zat-penalty')).toContain('5 (von SL)')
  })

  it.each([
    ['mehr als 1 z.AT', { heroExtraAngCount: 2 }, false],
    ['laufender Kampf', {}, true],
  ])('Haken gesperrt: %s', (_name, meta, started) => {
    state.started = started
    expect(mount(meta).q('zat').disabled).toBe(true)
  })

  it('ohne Freigabe ist alles gesperrt', () => {
    const { q, ui } = mount({ heroPlayerSettingsAllowed: false })
    for (const s of ['zat', 'zat-penalty', 'paat', 'paat-penalty']) {
      expect(q(s).disabled).toBe(true)
    }
    expect(q('locked').hidden).toBe(false)
    expect(ui.isAllowed()).toBe(false)
  })
})

describe('Spieler-Einstellungen: Speichern', () => {
  it('schreibt nur Geändertes', async () => {
    const { ui, set } = mount({ heroAtPenaltyZat: 5 })
    set('paat', false)
    await ui.save('hero')
    expect(state.meta).toEqual({ heroAtPenaltyZat: 5, heroPaAtAllowed: false })
    expect(restoreZat).not.toHaveBeenCalled()
  })

  it('ohne Änderung wird nicht geschrieben', async () => {
    await mount().ui.save('hero')
    expect(updateItems).not.toHaveBeenCalled()
  })

  it('Zusatzattacke anhaken entspricht Anzahl 1', async () => {
    const { ui, set } = mount()
    set('zat', true)
    set('zat-penalty', 3)
    await ui.save('hero')
    expect(state.meta).toEqual({ heroExtraAngCount: 1, heroAtPenaltyZat: 3 })
    expect(restoreZat).toHaveBeenCalledWith('hero')
  })

  it('abwählen entfernt nur die z.AT-Wurzel', async () => {
    const { ui, set } = mount({
      heroExtraAngCount: 1,
      phases: {
        links: [
          { id: 'zao', parentId: null, offset: 8 },
          { id: 'zat', parentId: null, offset: 4, heroExtra: 'ang' },
        ],
      },
      krZaoSlots: { zao: { kind: 'sra', marks: 1 }, zat: { kind: 'ang', marks: 1 } },
    })
    set('zat', false)
    await ui.save('hero')
    expect(state.meta.heroExtraAngCount).toBe(0)
    expect(state.meta.phases.links.map((l) => l.id)).toEqual(['zao'])
    expect(Object.keys(state.meta.krZaoSlots)).toEqual(['zao'])
    expect(patchStamps).toHaveBeenCalled()
  })

  it('Kampfbeginn bei offenem Fenster: Anzahl bleibt', async () => {
    const { ui, set } = mount()
    set('zat', true)
    state.started = true
    await ui.save('hero')
    expect(state.meta.heroExtraAngCount).toBeUndefined()
    expect(restoreZat).not.toHaveBeenCalled()
  })

  it('fremder Held: kein Schreiben', async () => {
    const { ui, set } = mount()
    set('paat', false)
    state.canEdit = false
    await ui.save('hero')
    expect(updateItems).not.toHaveBeenCalled()
  })

  it('Freigabe inzwischen entzogen: kein Wert geändert', async () => {
    const { ui, set } = mount()
    set('paat', false)
    state.meta.heroPlayerSettingsAllowed = false
    await ui.save('hero')
    expect(state.meta).toEqual({ heroPlayerSettingsAllowed: false })
  })
})

describe('Zusatzparade und Ansage-Regel', () => {
  const radio = (panel, value) =>
    panel.querySelector(`input[name="kampf-player-convert"][value="${value}"]`)
  const choose = (panel, value) => {
    radio(panel, value).checked = true
    radio(panel, value).dispatchEvent(new Event('change'))
  }

  it('Standard: keine Parade, nur Beginn und Ende', () => {
    const { q, panel } = mount()
    expect(q('par').checked).toBe(false)
    expect(radio(panel, 'none').checked).toBe(true)
    expect(radio(panel, 'none').parentElement.textContent.trim()).toBe(
      'Nur bei Beginn und Ende der Kampfrunde'
    )
  })

  it('Parade anhaken schreibt Anzahl 1 mit geladenem Schild', async () => {
    const { ui, set } = mount()
    set('par', true)
    await ui.save('hero')
    expect(state.meta).toEqual({ heroExtraParCount: 1, krParadeExtra: 0 })
  })

  it('Parade abwählen entfernt Schild und Stempel', async () => {
    const { ui, set } = mount({ heroExtraParCount: 1, krParadeExtra: 1 })
    set('par', false)
    await ui.save('hero')
    expect(state.meta).toEqual({ heroExtraParCount: 0 })
    const [filter] = patchStamps.mock.calls[0]
    const kept = filter({
      anchorId: 'a',
      entries: [{ itemId: 'hero', paradeExtra: true }, { itemId: 'hero' }],
    })
    expect(kept.entries).toEqual([{ itemId: 'hero' }])
  })

  it.each([
    ['firstPhase', { convertAllowFirstPhase: true }],
    ['entireRound', { convertAllowEntireRound: true, convertAnytimeEnabled: true }],
  ])('Ansage-Regel %s', async (mode, expected) => {
    const { ui, panel } = mount()
    choose(panel, mode)
    await ui.save('hero')
    expect(state.meta).toEqual(expected)
  })

  it('im Kampf sind Parade und Ansage-Regel gesperrt', () => {
    state.started = true
    const { q, panel } = mount()
    expect(q('par').disabled).toBe(true)
    expect(radio(panel, 'entireRound').disabled).toBe(true)
  })

  it('Kampfbeginn bei offenem Fenster: nichts davon wird geschrieben', async () => {
    const { ui, set, panel } = mount()
    set('par', true)
    choose(panel, 'entireRound')
    state.started = true
    await ui.save('hero')
    expect(state.meta).toEqual({})
  })

  it('mehr als 1 Zusatzparade legt die SL fest', () => {
    expect(mount({ heroExtraParCount: 2 }).q('par').disabled).toBe(true)
  })

  it('Hinweis, wenn Attacke und Parade angehakt sind', () => {
    const { q, set } = mount()
    set('zat', true)
    expect(q('extra-note').hidden).toBe(true)
    set('par', true)
    expect(q('extra-note').hidden).toBe(false)
  })
})

describe('LE & Tod', () => {
  const death = (panel, value) =>
    panel.querySelector(`input[name="kampf-player-death"][value="${value}"]`)
  const choose = (panel, value) => {
    death(panel, value).checked = true
    death(panel, value).dispatchEvent(new Event('change'))
  }

  it('Standard Mensch: unfähig an, Schwelle 5, Tod ab −KO', () => {
    const { q, panel, options } = mount({ heroExKo: '12' })
    expect(q('unf').checked).toBe(true)
    expect(q('unf-threshold').value).toBe('5')
    expect(options('unf-threshold')).toEqual(['0', '5'])
    expect(death(panel, 'minusKo').checked).toBe(true)
    expect(death(panel, 'lt0').disabled).toBe(true)
    expect(death(panel, 'minusOnePointFiveKo').disabled).toBe(false)
    expect(q('death-hint').hidden).toBe(true)
  })

  it('Vierbeiner: Schwelle 0 und Todesregel von der SL festgelegt', () => {
    const { q, panel } = mount({ heroExWappenTemplate: 'vierbeiner' })
    expect(q('unf-threshold').value).toBe('0')
    expect(death(panel, 'lt0').checked).toBe(true)
    expect(death(panel, 'minusKo').disabled).toBe(true)
    expect(q('death-hint').textContent).toBe('Von der Spielleitung festgelegt.')
  })

  it('Wert der SL bleibt sichtbar, fehlendes KO wird gemeldet', () => {
    const { q, options } = mount({ heroExUnfaehigThreshold: '8' })
    expect(options('unf-threshold')).toContain('8 (von SL)')
    expect(q('death-hint').textContent).toContain('Ohne KO-Wert')
  })

  it('speichert Abschalten und Todesregel, Auto-Mods werden neu berechnet', async () => {
    const { ui, set, panel } = mount()
    set('unf', false)
    choose(panel, 'minusOnePointFiveKo')
    await ui.save('hero')
    expect(state.meta).toEqual({
      heroExUnfaehigOff: true,
      heroDeathMode: 'minusOnePointFiveKo',
    })
    expect(refreshMods).toHaveBeenCalledWith('hero')
  })

  it('speichert die Schwelle', async () => {
    const { ui, set } = mount()
    set('unf-threshold', 0)
    await ui.save('hero')
    expect(state.meta).toEqual({ heroExUnfaehigThreshold: '0' })
  })

  it('im Kampf alles gesperrt und bei Kampfbeginn nichts geschrieben', async () => {
    const { ui, set, q, panel } = mount()
    set('unf', false)
    state.started = true
    await ui.save('hero')
    expect(state.meta).toEqual({})
    ui.sync({})
    expect(q('unf').disabled).toBe(true)
    expect(q('unf-threshold').disabled).toBe(true)
    expect(death(panel, 'minusKo').disabled).toBe(true)
  })

  it('SL stellt inzwischen LE <= 0 ein: Spielerwahl wird verworfen', async () => {
    const { ui, panel } = mount()
    choose(panel, 'minusOnePointFiveKo')
    state.meta.heroDeathMode = 'lt0'
    await ui.save('hero')
    expect(state.meta).toEqual({ heroDeathMode: 'lt0' })
  })
})

describe('Parade aufspalten im Spielerfenster', () => {
  const radio = (panel, value) =>
    panel.querySelector(`input[name="kampf-player-abw-split"][value="${value}"]`)

  it('Standard aus, Wahl wird gespeichert', async () => {
    const { ui, panel } = mount()
    expect(radio(panel, '0').checked).toBe(true)
    radio(panel, '3').checked = true
    radio(panel, '3').dispatchEvent(new Event('change'))
    await ui.save('hero')
    expect(state.meta).toEqual({ heroAbwSplit: 3 })
  })

  it('mit Zusatzparade gesperrt, ohne Haken wieder wählbar', () => {
    const { set, panel } = mount({ heroExtraParCount: 1 })
    expect(radio(panel, '2').disabled).toBe(true)
    set('par', false)
    expect(radio(panel, '2').disabled).toBe(false)
  })

  it('in der laufenden Runde gesperrt', () => {
    state.started = true
    expect(radio(mount().panel, '2').disabled).toBe(true)
  })
})

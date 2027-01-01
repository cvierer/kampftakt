// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'

const obr = vi.hoisted(() => {
  const state = { items: [], writes: 0, role: true }
  return {
    state,
    default: {
      isAvailable: false,
      onReady: () => {},
      scene: {
        items: {
          getItems: async () => state.items,
          updateItems: async (ids, fn) => {
            state.writes += 1
            fn(state.items.filter((i) => ids.includes(i.id)))
          },
        },
      },
    },
  }
})

vi.mock('@owlbear-rodeo/sdk', () => ({
  default: obr.default,
  isImage: () => false,
  isLabel: () => false,
}))
vi.mock('./editAccess.js', () => ({
  isGmSync: () => obr.state.role,
  canEditSceneItem: () => true,
}))

import {
  applyModsToHeroes,
  groupModNotice,
  groupRemovalTarget,
  itemIdsWithGroupRef,
  removeGroupMods,
} from './heroGroupMods.js'
import { heroGroupMembers, readHeroGroups, toggleHeroGroup } from './heroGroups.js'
import { createHeroGroupGrid } from './heroGroupGrid.js'
import { createGroupModMarker } from './groupModMarker.js'
import { removeWithGroupChoice } from './groupRemoveChoice.js'
import { mountGroupMenu } from './groupMenu.js'
import { createModTargetPicker } from './modTargetPicker.js'
import { readHeroExMods } from './heroExMods.js'
import { mountHeroExpandBlock, readHeroExpandSnapshot } from './iniModMeta.js'
import { TRACKER_ITEM_META_KEY } from './participants.js'

const token = (id, meta) => ({
  id,
  name: id,
  metadata: { [TRACKER_ITEM_META_KEY]: { initiative: '12', ...meta } },
})
const metaOf = (id) =>
  obr.state.items.find((i) => i.id === id).metadata[TRACKER_ITEM_META_KEY]
const mod = (field, extra) => ({
  field,
  delta: -2,
  duration: 1,
  permanent: true,
  currentRound: 1,
  currentNavIni: 12,
  groupRef: 'ref-1',
  ...extra,
})
const ctx = { round: 1, navIni: 12 }
const apply = (ids, mods) =>
  applyModsToHeroes(ids, {
    mods,
    derivedMods: [],
    ctx,
    readSnapshot: readHeroExpandSnapshot,
  })

beforeEach(() => {
  obr.state.items = [
    token('HeldA', { heroGroup: 1, heroExAt: '14', heroExMu: '12' }),
    token('HeldB', { heroGroup: 1, heroExMu: '13' }),
    token('HeldC', { heroGroup: 2, heroExAt: '11' }),
  ]
  obr.state.writes = 0
  obr.state.role = true
})

describe('Gruppenzuordnung', () => {
  const ids = (g) => heroGroupMembers(obr.state.items, g).map((i) => i.id)

  it('liest Listen und den alten Einzelwert, sonst nichts', () => {
    expect(readHeroGroups({ heroGroup: 2 })).toEqual([2])
    expect(readHeroGroups({ heroGroup: [3, 1, 3, 7] })).toEqual([1, 3])
    expect(readHeroGroups({ heroGroup: 7 })).toEqual([])
  })

  it('erlaubt mehrere Gruppen und übernimmt den alten Einzelwert', async () => {
    await toggleHeroGroup(['HeldA'], 3)
    expect(metaOf('HeldA').heroGroup).toEqual([1, 3])
    await toggleHeroGroup(['HeldA'], 1)
    await toggleHeroGroup(['HeldA'], 3)
    expect(metaOf('HeldA')).not.toHaveProperty('heroGroup')
  })

  it('fügt bei gemischter Auswahl allen hinzu und leert mit 0', async () => {
    await toggleHeroGroup(['HeldA', 'HeldC'], 1)
    expect(ids(1)).toEqual(['HeldA', 'HeldB', 'HeldC'])
    expect(readHeroGroups(metaOf('HeldC'))).toEqual([1, 2])
    await toggleHeroGroup(['HeldC'], 0)
    expect(metaOf('HeldC')).not.toHaveProperty('heroGroup')
  })

  it('2×2-Feld schaltet per Klick, ohne den Klick an die Zeile weiterzugeben', async () => {
    const row = document.createElement('li')
    const onRowClick = vi.fn()
    row.addEventListener('click', onRowClick)
    row.appendChild(createHeroGroupGrid('HeldA', metaOf('HeldA')))
    const btn = (g) => row.querySelector(`[data-group="${g}"]`)
    expect(btn(1).getAttribute('aria-pressed')).toBe('true')
    btn(4).click()
    btn(2).click()
    await new Promise((r) => setTimeout(r, 0))
    expect(readHeroGroups(metaOf('HeldA'))).toEqual([1, 2, 4])
    expect(btn(4).getAttribute('aria-pressed')).toBe('true')
    expect(onRowClick).not.toHaveBeenCalled()
  })

  it('Kontextmenü schaltet für alle markierten Kämpfer', async () => {
    const host = document.createElement('div')
    mountGroupMenu(host, obr.state.items.slice(0, 2))
    const btn = host.querySelector('[data-group="4"]')
    btn.click()
    await new Promise((r) => setTimeout(r, 0))
    expect(ids(4)).toEqual(['HeldA', 'HeldB'])
    expect(btn.getAttribute('aria-pressed')).toBe('true')
    btn.click()
    await new Promise((r) => setTimeout(r, 0))
    expect(ids(4)).toEqual([])
  })
})

describe('Gruppenmod am Kästchen', () => {
  const prepare = async () => {
    await apply(['HeldA', 'HeldB'], [mod('mu', { groupNo: 1 })])
    return readHeroExMods(metaOf('HeldA'))[0]
  }

  it('zeigt G1 und beim Überfahren die Namen', async () => {
    const first = await prepare()
    const chip = document.createElement('div')
    chip.title = 'MU -2'
    const marker = createGroupModMarker(chip, metaOf('HeldA'), { modId: first.id })
    expect(marker.textContent).toBe('G1')
    chip.dispatchEvent(new Event('pointerenter'))
    await new Promise((r) => setTimeout(r, 0))
    expect(chip.title).toBe('Gruppenmod G1, noch bei 2 Helden: HeldA, HeldB\nMU -2')
  })

  it('bleibt für Spieler und Einzelmods weg', async () => {
    const first = await prepare()
    obr.state.role = false
    const chip = document.createElement('div')
    expect(createGroupModMarker(chip, metaOf('HeldA'), { modId: first.id })).toBeNull()
    obr.state.role = true
    expect(createGroupModMarker(chip, metaOf('HeldC'), { modId: first.id })).toBeNull()
  })

  it.each([
    ['Nur dieser Held', 'single', 1],
    ['Ganze Gruppe', 'group', 0],
    ['Abbrechen', 'cancel', 1],
  ])('Abfrage „%s“', async (label, expected, remainingB) => {
    const first = await prepare()
    const pending = removeWithGroupChoice(metaOf('HeldA'), { modId: first.id }, ctx)
    await new Promise((r) => setTimeout(r, 0))
    expect(document.querySelector('.kampf-confirm__text').textContent).toContain('HeldA, HeldB')
    const buttons = [...document.querySelectorAll('.kampf-confirm__actions button')]
    buttons.find((b) => b.textContent === label).click()
    expect(await pending).toBe(expected)
    expect(readHeroExMods(metaOf('HeldB'))).toHaveLength(remainingB)
  })
})
describe('Gruppenmod', () => {
  it('wirkt in einem Schreibvorgang und überspringt fehlende Werte mit Hinweis', async () => {
    const result = await apply(['HeldA', 'HeldB'], [mod('at'), mod('mu')])
    expect(obr.state.writes).toBe(1)
    expect(readHeroExMods(metaOf('HeldA')).map((m) => m.field)).toEqual(['at', 'mu'])
    expect(readHeroExMods(metaOf('HeldB')).map((m) => m.field)).toEqual(['mu'])
    expect(readHeroExMods(metaOf('HeldC'))).toEqual([])
    expect(groupModNotice(result)).toBe('AT übersprungen bei HeldB')
  })

  it('leitet Werte je Held ab und überspringt Helden ohne Eigenschaften', async () => {
    const attrs = ['Mu', 'Kl', 'In', 'Ff', 'Ge', 'Kk', 'Ko']
    Object.assign(metaOf('HeldA'), Object.fromEntries(attrs.map((a) => [`heroEx${a}`, '12'])))
    const result = await applyModsToHeroes(['HeldA', 'HeldB'], {
      mods: [mod('mu', { bundleId: 'p' })],
      derivedMods: [mod('at', { delta: 0, derivedDynamic: true, bundleId: 'd', parentBundleId: 'p' })],
      ctx,
      readSnapshot: readHeroExpandSnapshot,
    })
    expect(readHeroExMods(metaOf('HeldA')).map((m) => m.field)).toEqual(['mu', 'at'])
    expect(readHeroExMods(metaOf('HeldB')).map((m) => m.field)).toEqual(['mu'])
    expect(groupModNotice(result)).toBe('Ableitung übersprungen bei HeldB')
  })

  it('entfernt den Mod bei allen Helden der Anwendung', async () => {
    await apply(['HeldA', 'HeldB'], [mod('mu')])
    const [first] = readHeroExMods(metaOf('HeldA'))
    const target = groupRemovalTarget(metaOf('HeldA'), { modId: first.id })
    const ids = itemIdsWithGroupRef(obr.state.items, target)
    expect(ids).toEqual(['HeldA', 'HeldB'])
    await removeGroupMods(ids, target, ctx)
    expect(readHeroExMods(metaOf('HeldA'))).toEqual([])
    expect(readHeroExMods(metaOf('HeldB'))).toEqual([])
  })
})

describe('Mod-Fenster im Heldenblock', () => {
  const flush = () => new Promise((r) => setTimeout(r, 20))
  const openModFor = (field) => {
    const container = document.body.appendChild(document.createElement('div'))
    mountHeroExpandBlock(container, {
      itemId: 'HeldA',
      meta: metaOf('HeldA'),
      canEdit: true,
      displayName: 'HeldA',
    })
    container.querySelector('.init-hero-ex__mod-toggle').click()
    container.querySelector(`[data-mod-field="${field}"]`).click()
    return container
  }
  const submit = async (container, value) => {
    const inp = container.querySelector('.init-hero-ex__mod-pop__inp--num-delta')
    inp.value = value
    container.querySelector('.init-hero-ex__mod-pop__ok').click()
    await flush()
  }

  it('legt den Mod bei Wahl von G1 bei allen Mitgliedern an', async () => {
    const container = openModFor('mu')
    await flush()
    /* Zielwahl sitzt in der Kopfzeile, keine eigene Zeile. */
    expect(container.querySelector('.init-hero-ex__mod-pop__head-top .kampf-mod-target')).not.toBeNull()
    container.querySelector('.kampf-mod-target [data-group="1"]').click()
    await submit(container, '-2')
    expect(readHeroExMods(metaOf('HeldA')).map((m) => [m.field, m.delta])).toEqual([['mu', -2]])
    expect(readHeroExMods(metaOf('HeldB')).map((m) => [m.field, m.delta])).toEqual([['mu', -2]])
    expect(readHeroExMods(metaOf('HeldC'))).toEqual([])
    expect(readHeroExMods(metaOf('HeldB'))[0].groupNo).toBe(1)
    container.remove()
  })

  it('verwirft beim Zurückschalten auf H einen Wert, den der Held nicht hat', async () => {
    Object.assign(metaOf('HeldB'), { heroExExtraField: 'ke', heroExKe: '20' })
    const container = openModFor('mu')
    await flush()
    const target = (g) => container.querySelector(`.kampf-mod-target [data-group="${g}"]`).click()
    target(1)
    const sel = container.querySelector('select.init-hero-ex__mod-pop__sel')
    sel.value = 'ke'
    sel.dispatchEvent(new Event('change'))
    target(0)
    await submit(container, '-2')
    expect(readHeroExMods(metaOf('HeldA'))).toEqual([])
    container.remove()
  })

  it('lädt eine Vorlage zwischen Name und Farben und legt sie erst mit „Anlegen“ an', async () => {
    const container = openModFor('mu')
    await flush()
    const head = container.querySelector('.init-hero-ex__mod-pop__head-top')
    const btn = head.querySelector('.kampf-mod-tpl__btn')
    expect(btn.previousElementSibling.classList.contains('init-hero-ex__mod-pop__head-bez')).toBe(true)
    expect(btn.nextElementSibling.classList.contains('init-hero-ex__mod-pop__chip-colors')).toBe(true)
    btn.click()
    container.querySelector('[data-template="Liegend"]').click()
    expect(container.querySelector('.init-hero-ex__mod-pop__inp--bez20').value).toBe('Liegend')
    expect(readHeroExMods(metaOf('HeldA'))).toEqual([])
    container.querySelector('.init-hero-ex__mod-pop__ok').click()
    await flush()
    expect(
      readHeroExMods(metaOf('HeldA')).map((m) => [m.field, m.delta, m.permanent, m.label])
    ).toEqual([['at', -3], ['pa', -3], ['a', 0]].map(([f, d]) => [f, d, true, 'Liegend']))
    container.remove()
  })

  it('wirkt ohne Zielwahl nur auf den geöffneten Helden', async () => {
    const container = openModFor('mu')
    await flush()
    await submit(container, '+1')
    expect(readHeroExMods(metaOf('HeldA'))).toHaveLength(1)
    expect(readHeroExMods(metaOf('HeldB'))).toEqual([])
    container.remove()
  })
})

describe('Zielauswahl im Mod-Fenster', () => {
  it('startet auf H, zeigt Mitgliederzahlen und sperrt leere Gruppen', async () => {
    const picker = createModTargetPicker({ onChange: () => {} })
    await picker.open(true)
    const btn = (g) => picker.el.querySelector(`[data-group="${g}"]`)
    expect(btn(0).getAttribute('aria-pressed')).toBe('true')
    expect(btn(1).textContent).toBe('G1')
    expect(btn(1).title).toBe('G1 (2): HeldA, HeldB')
    expect(btn(3).disabled).toBe(true)
    btn(1).click()
    expect(picker.members()).toHaveLength(2)
    await picker.open(true)
    expect(picker.group()).toBe(0)
  })

  it('ist für Spieler ausgeblendet', async () => {
    obr.state.role = false
    const picker = createModTargetPicker({ onChange: () => {} })
    await picker.open(true)
    expect(picker.el.hidden).toBe(true)
  })
})

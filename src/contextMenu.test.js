import { beforeEach, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ gm: true, menus: [], updateItems: null }))

vi.mock('@owlbear-rodeo/sdk', () => ({
  default: {
    contextMenu: { create: (menu) => env.menus.push(menu) },
    scene: { items: { updateItems: (...a) => env.updateItems(...a) } },
  },
  isImage: () => false,
  isLabel: () => false,
}))
vi.mock('./editAccess.js', () => ({
  isEditAccessReady: () => true,
  isGmSync: () => env.gm,
  canEditSceneItem: () => true,
}))

import { setupContextMenu } from './contextMenu.js'

const addRemoveMenu = () => {
  setupContextMenu()
  return env.menus.find((m) => m.id.endsWith('/context-menu'))
}

beforeEach(() => {
  env.gm = true
  env.menus = []
  env.updateItems = vi.fn()
})

describe('Kampfliste: Hinzufügen und Entfernen', () => {
  it('beide Menüeinträge gibt es nur für die Spielleitung', () => {
    expect(addRemoveMenu().icons.map((i) => i.filter.roles)).toEqual([['GM'], ['GM']])
  })

  it('ein Spieler ändert auch per Klick nichts', () => {
    const menu = addRemoveMenu()
    env.gm = false
    menu.onClick({ items: [{ id: 'a', metadata: {} }] })
    expect(env.updateItems).not.toHaveBeenCalled()
  })

  it('die Spielleitung kann hinzufügen', () => {
    addRemoveMenu().onClick({ items: [{ id: 'a', metadata: {} }] })
    expect(env.updateItems).toHaveBeenCalledTimes(1)
  })
})

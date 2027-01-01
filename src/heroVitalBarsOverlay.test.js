import { describe, expect, it, vi } from 'vitest'

vi.mock('@owlbear-rodeo/sdk', () => ({
  default: {},
  buildShape: vi.fn(() => ({})),
  isImage: (item) => item?.type === 'IMAGE' || Boolean(item?.image),
}))

vi.mock('./editAccess.js', () => ({
  isGmSync: vi.fn(() => true),
  canEditSceneItem: vi.fn(() => true),
}))

const {
  BAR_ABOVE,
  BAR_H,
  BAR_INSET,
  parseVitalNumber,
  readHeroVitalBars,
  shouldShowVitalBarsForItem,
  vitalBarFillColor,
  vitalBarGeometry,
  vitalBarItemId,
  vitalFillRatio,
  VITAL_BAR_W,
} = await import('./heroVitalBarsOverlay.js')

describe('readHeroVitalBars', () => {
  it('zeigt einen Balken nur wenn der aktuelle Wert eingetragen ist', () => {
    expect(
      readHeroVitalBars({
        heroExLe: '20',
        heroExLeMax: '30',
        heroExAe: '12',
        heroExAeMax: '18',
        heroExKe: '5',
        heroExKeMax: '10',
      }).map((b) => b.kind)
    ).toEqual(['le', 'ae', 'ke'])

    expect(
      readHeroVitalBars({
        heroExLe: '10',
        heroExLeMax: '10',
        heroExAeMax: '18',
        heroExKeMax: '10',
      }).map((b) => b.kind)
    ).toEqual(['le'])
  })

  it('rechnet den Füllstand aus Wert/Max', () => {
    expect(vitalFillRatio(15, 30)).toBe(0.5)
    expect(parseVitalNumber('12')).toBe(12)
    expect(vitalBarFillColor('ae', 0.2)).toBe('#1e88e5')
    expect(vitalBarFillColor('le', 'crit')).toBe('#e43424')
  })

  const leBar = (le, extra = {}) =>
    readHeroVitalBars({ heroExLe: le, heroExLeMax: '40', heroExKo: '10', ...extra })[0]

  it('färbt LE in denselben Bändern wie der Heldenblock', () => {
    const bands = ['40', '33', '28', '23', '18', '12', '8', '5'].map((v) => leBar(v).band)
    expect(bands).toEqual(['std', 'gly', 'yel', 'yor', 'alert', 'peril', 'crit', 'sig'])
  })

  it('füllt bei LE unter 0 nach Tiefe von rechts', () => {
    const bar = leBar('-8')
    expect(bar).toMatchObject({ band: 'neg-le', fromRight: true, ratio: 0.5 })
    const layout = { center: { x: 100, y: 200 }, barW: VITAL_BAR_W, tokenTop: 160 }
    const geo = vitalBarGeometry(layout, 0, bar.ratio, bar.fromRight)
    expect(geo.fillX + geo.fillW).toBeCloseTo(geo.bgX + geo.bgW - BAR_INSET, 5)
  })

  it('rechnet LE-Mods wie der Heldenblock ein', () => {
    const mod = { id: 'm1', field: 'le', delta: -20, duration: 1, permanent: true, addedRound: 1 }
    const bar = leBar('30', { initiative: '12', heroExMods: [mod] })
    expect(bar.value).toBe(10)
    expect(bar.band).toBe('crit')
  })
})

describe('shouldShowVitalBarsForItem', () => {
  const hero = {
    id: 'h1',
    type: 'IMAGE',
    image: { width: 100, height: 100 },
    layer: 'CHARACTER',
    visible: true,
    createdUserId: 'p1',
    metadata: { 'kampftakt.tracker/metadata': { heroExLe: '10' } },
  }

  it('zeigt Balken für GM und zugeordnete Spieler-Helden', async () => {
    const { canEditSceneItem } = await import('./editAccess.js')
    vi.mocked(canEditSceneItem).mockReturnValue(true)
    expect(shouldShowVitalBarsForItem(hero, { isGm: true })).toBe(true)
    expect(shouldShowVitalBarsForItem(hero, { isGm: false })).toBe(true)
    vi.mocked(canEditSceneItem).mockReturnValue(false)
    expect(shouldShowVitalBarsForItem(hero, { isGm: false })).toBe(false)
  })

  it('baut stabile Overlay-IDs', () => {
    expect(vitalBarItemId('h1', 'le', 'fill')).toBe(
      'kampftakt/hero-vital/h1/le/fill'
    )
  })

  it('zeichnet die Map-Balken 112 px breit', () => {
    expect(VITAL_BAR_W).toBe(112)
  })

  it('setzt die Map-Balken etwas höher und etwas dicker', () => {
    expect(BAR_H).toBe(8)
    expect(BAR_ABOVE).toBe(9)
  })

  it('setzt RECTANGLE-Top-Left so, dass der Balken mittig über dem Token sitzt', () => {
    const layout = {
      center: { x: 100, y: 200 },
      barW: VITAL_BAR_W,
      tokenTop: 160,
    }
    const geo = vitalBarGeometry(layout, 0, 0.5)
    expect(geo.bgX).toBe(100 - VITAL_BAR_W / 2)
    expect(geo.bgX + geo.bgW / 2).toBe(100)
    expect(geo.bgW).toBe(VITAL_BAR_W)
    expect(geo.y + BAR_H).toBe(layout.tokenTop - BAR_ABOVE)
  })

  it('hält die Füllung im Balken, links bündig und prozentual einheitlich', () => {
    const layout = {
      center: { x: 100, y: 200 },
      barW: VITAL_BAR_W,
      tokenTop: 160,
    }
    const innerW = VITAL_BAR_W - BAR_INSET * 2
    for (const ratio of [0.2, 0.5, 1]) {
      const geo = vitalBarGeometry(layout, 0, ratio)
      expect(geo.fillX).toBe(geo.bgX + BAR_INSET)
      expect(geo.fillW).toBeCloseTo(innerW * ratio, 5)
      expect(geo.fillX).toBeGreaterThanOrEqual(geo.bgX + BAR_INSET)
      expect(geo.fillX + geo.fillW).toBeLessThanOrEqual(
        geo.bgX + geo.bgW - BAR_INSET + 0.001
      )
      expect(geo.fillY).toBeGreaterThanOrEqual(geo.y)
      expect(geo.fillY + geo.fillH).toBeLessThanOrEqual(geo.y + BAR_H)
    }
    const stacked = vitalBarGeometry(layout, 1, 0.33)
    const base = vitalBarGeometry(layout, 0, 0.33)
    expect(stacked.bgX).toBe(base.bgX)
    expect(stacked.fillX).toBe(base.fillX)
    expect(stacked.y).toBeLessThan(base.y)
  })
})

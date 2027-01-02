/**
 * Sternenkette: zählt direkt aufeinanderfolgende Sterne (sonstige Aktion) über
 * 1. und 2. Aktion und über die Kampfrunden. Leer oder Schwert beginnt neu.
 * Nur Anzeige, sperrt nichts.
 */
import OBR from '@owlbear-rodeo/sdk'
import { consumeOneChargeValue } from './krDigit.js'
import {
  KR_ABW,
  KR_FIRST_SLOT_KIND,
  KR_LH_VOID_BY_TRANSFER,
  KR_PRIMARY_VOID_BY_ABW_TRANSFER,
  KR_ZAO_SLOTS,
} from './krMetaKeys.js'
import { readKrFirstSlotKind } from './krPrimaryField.js'
import { readEffectiveZaoSlotKind, readZaoSlots } from './krZaoSlots.js'
import { isLhActive } from './lhMeta.js'
import { TRACKER_ITEM_META_KEY } from './participants.js'
import { normalizePhases } from './phaseLinks.js'
import { getRoomSettings } from './roomSettings.js'

/** `{ r: Kampfrunde, n: Kettenlänge zu deren Beginn, s: Stern je Aktion zuvor }` */
export const KR_STAR_CHAIN = 'krStarChain'

const BADGE_CLASS = 'init-kr-star-chain'

const isStarKind = (kind) => kind === 'sra' || kind === 'lh'

const actionRootIds = (meta) =>
  normalizePhases(meta.phases)
    .links.filter((l) => l.parentId === null && !l.heroExtra)
    .map((l) => l.id)

/**
 * Aktionen der laufenden Runde in Reihenfolge; `linkId` null = 1. Aktion.
 * `override` ersetzt die Art einer Aktion (Vorschau beim Umschalten).
 */
function starActions(meta, override) {
  /* Eine L.H. mit eingetragener Zahl zeigt die Sanduhr statt einer Kette. */
  const counted = getRoomSettings().countStarChain && !isLhActive(meta)
  const slots = readZaoSlots(meta)
  const motherVoid = Boolean(
    meta[KR_PRIMARY_VOID_BY_ABW_TRANSFER] || meta[KR_LH_VOID_BY_TRANSFER]
  )
  const actions = [
    {
      linkId: null,
      kind: motherVoid ? 'uo' : readKrFirstSlotKind(meta),
    },
    ...actionRootIds(meta).map((linkId) => ({
      linkId,
      kind: slots[linkId] ? readEffectiveZaoSlotKind(slots[linkId]) : 'uo',
    })),
  ]
  return actions.map(({ linkId, kind }) => ({
    linkId,
    star:
      counted &&
      isStarKind(override && override.linkId === linkId ? override.kind : kind),
  }))
}

const chainAfter = (start, actions) =>
  actions.reduce((n, a) => (a.star ? n + 1 : 0), start)

const readCarry = (meta) => Number(meta?.[KR_STAR_CHAIN]?.n) || 0

/**
 * @returns {number} Stelle dieser Aktion in der Kette, 0 ohne Stern
 */
export function starChainNumber(meta, linkId = null, kind) {
  if (!meta) return 0
  const actions = starActions(meta, kind ? { linkId, kind } : null)
  const index = actions.findIndex((a) => a.linkId === linkId)
  if (index < 0) return 0
  return chainAfter(readCarry(meta), actions.slice(0, index + 1))
}

/**
 * Kettenlänge und Sterne der alten Runde merken. Ein zweiter Aufruf für dieselbe
 * Runde liefert den gemerkten Stand und zählt nicht doppelt.
 *
 * @returns {boolean[] | null} Stern-Aktionen, die stehen bleiben (1. zuerst)
 */
export function carryStarChain(m, targetRound) {
  /* Abgeschaltet: nichts stehen lassen, später neu zählen. */
  if (!getRoomSettings().countStarChain) {
    delete m[KR_STAR_CHAIN]
    return null
  }
  const known = m[KR_STAR_CHAIN]
  if (targetRound != null && known?.r === targetRound) return known.s
  const actions = starActions(m)
  const stars = actions.map((a) => a.star)
  if (!stars.includes(true)) {
    delete m[KR_STAR_CHAIN]
    return null
  }
  m[KR_STAR_CHAIN] = {
    r: targetRound ?? null,
    n: chainAfter(readCarry(m), actions),
    s: stars,
  }
  return stars
}

/**
 * Vor dem Entfernen der 2. Aktion beim Rundenwechsel aufrufen, sonst fehlt sie
 * beim Zählen.
 */
export async function rememberStarChains(targetRound) {
  const items = await OBR.scene.items.getItems((item) => {
    const meta = item.metadata?.[TRACKER_ITEM_META_KEY]
    return Boolean(
      meta && (meta[KR_STAR_CHAIN] || starActions(meta).some((a) => a.star))
    )
  })
  if (items.length === 0) return
  await OBR.scene.items.updateItems(
    items.map((i) => i.id),
    (drafts) => {
      for (const d of drafts) {
        const m = d.metadata[TRACKER_ITEM_META_KEY]
        if (m) carryStarChain(m, targetRound)
      }
    }
  )
}

/** 1. Aktion vor dem Auffüllen wieder auf Stern stellen. */
export function restoreMotherStar(m, stars) {
  if (stars?.[0]) m[KR_FIRST_SLOT_KIND] = 'sra'
}

/**
 * Weitere Aktionen nach dem Auffüllen wieder auf Stern stellen. Aus einem
 * leeren Feld kostet das wie beim Anklicken das dort liegende Schild.
 */
export function restoreFurtherStars(m, stars) {
  if (!stars) return
  const slots = readZaoSlots(m)
  actionRootIds(m).forEach((linkId, i) => {
    const slot = slots[linkId]
    if (!stars[i + 1] || !slot) return
    if (readEffectiveZaoSlotKind(slot) === 'uo') {
      if (!slot.lodgedAbw) return
      m[KR_ABW] = consumeOneChargeValue(m[KR_ABW])
    }
    slots[linkId] = { kind: 'sra', marks: 1 }
    m[KR_ZAO_SLOTS] = slots
  })
}

/** Zahl am Stern; erst ab dem zweiten sichtbar. */
export function markStarChain(icon, number) {
  icon.querySelector(`.${BADGE_CLASS}`)?.remove()
  if (number < 2) return
  const badge = document.createElement('span')
  badge.className = BADGE_CLASS
  badge.textContent = String(number)
  if (number >= 10) badge.classList.add(`${BADGE_CLASS}--wide`)
  icon.appendChild(badge)
}

/** Nach jedem Neuzeichnen: ein Wechsel an einer Aktion ändert auch die Zahlen der folgenden. */
export function syncStarChainInList(listRoot, items) {
  const metaById = new Map(
    (items ?? []).map((i) => [i.id, i.metadata?.[TRACKER_ITEM_META_KEY]])
  )
  for (const shell of listRoot.querySelectorAll('[data-kr-slot-kind]')) {
    const icon = shell.querySelector('.init-kr-primary-main__icon')
    const row = shell.closest('li')
    if (!icon || !row) continue
    const meta = metaById.get(row.dataset.phaseOwnerId || row.dataset.itemId)
    const linkId = row.dataset.phaseLinkId || null
    markStarChain(
      icon,
      starChainNumber(meta, linkId, shell.dataset.krSlotKind)
    )
  }
}

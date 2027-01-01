/**
 * Abgleich „Soll gegen Ist“: trägt Zonenmods beim Betreten ein und entfernt sie
 * beim Verlassen. Geschrieben wird nur bei Unterschieden, in einem Vorgang.
 */
import OBR from '@owlbear-rodeo/sdk'
import { getCombat, getIniTieOrder } from './combatRoom.js'
import {
  computeHeroExModsNavIniForPrune,
  HERO_EX_MODS,
  krIntervalsPassed,
  MAX_HERO_EX_MOD_UI_SLOTS,
  MOD_FIELD_LABEL,
  modRemaining,
  readHeroExMods,
  ticksPassedForMod,
} from './heroExMods.js'
import { HERO_EX_LE, HERO_EX_REV } from './heroExMetaKeys.js'
import {
  countHeroSlots,
  heroCanDerive,
  heroHasModField,
  refreshHeroModsMeta,
} from './heroGroupMods.js'
import { readHeroExpandSnapshot } from './heroSnapshot.js'
import { readLhMechanics } from './lhMeta.js'
import {
  activeZones,
  isZoneModBundle,
  zoneModRecords,
  zoneModSignature,
  zonesForHero,
  zoneTimingSignature,
} from './modZoneData.js'
import { readOwnerIniReferenceForMods } from './ownerIniReference.js'
import {
  getTokenListDisplayName,
  TRACKER_ITEM_META_KEY,
  ZONE_ENTRY_KEY,
} from './participants.js'

/* Unendlich (Rundenbeginn/-ende) übersteht das Speichern als JSON nicht. */
const storableIni = (ini) => Math.max(-999, Math.min(999, ini))

/**
 * Soll-Zustand eines Helden.
 *
 * @returns {{ mods: object[], entries: Record<string, object>, notices: string[],
 *   leDelta: number }} `leDelta`: jetzt fällige LE-Buchung
 */
function planHero(hero, zones, ctx) {
  const meta = hero.metadata[TRACKER_ITEM_META_KEY]
  const name = getTokenListDisplayName(hero)
  const notices = []
  const entries = {}
  let leDelta = 0
  let mods = readHeroExMods(meta).filter((m) => !isZoneModBundle(m.bundleId))
  if (zones.length === 0) return { mods, entries, notices, leDelta }
  const snap = readHeroExpandSnapshot(meta)
  const ownerIni = readOwnerIniReferenceForMods(meta)
  const mechanics = readLhMechanics(meta)
  const running = (mod) =>
    ownerIni == null || modRemaining(mod, ownerIni, ctx.round, ctx.navIni, mechanics) > 0
  const takts = (mod) =>
    mod.accrual === 'round'
      ? krIntervalsPassed(mod, ctx.round)
      : ticksPassedForMod(mod, ownerIni, ctx.round, ctx.navIni, mechanics)

  for (const zone of zones) {
    const sig = zoneTimingSignature(zone)
    const known = meta[ZONE_ENTRY_KEY]?.[zone.id]
    const entry =
      known?.sig === sig
        ? { ...known }
        : { sig, round: ctx.round, nav: storableIni(ctx.navIni) }
    entries[zone.id] = entry
    /* Normalisiert wie gespeicherte Mods, damit der Vergleich stimmt. */
    const records = readHeroExMods({ [HERO_EX_MODS]: zoneModRecords(zone, entry) })
    const rows = records.filter((r) => !r.derivedDynamic)
    const fitting = rows.filter((r) => heroHasModField(snap, r.field))
    for (const r of rows) {
      if (!fitting.includes(r)) {
        notices.push(`${MOD_FIELD_LABEL[r.field]} übersprungen bei ${name}`)
      }
    }
    /* Abgelaufenes bleibt weg, solange der Held die Zone nicht neu betritt. */
    const paidBefore = entry.book
    let zoneDelta = 0
    const live = []
    for (const r of fitting) {
      if (!r.booked) {
        if (running(r)) live.push(r)
        continue
      }
      /* Erster Takt erst nach dem Betreten; „Zurück“ bucht nie doppelt. */
      const limit = r.permanent ? Infinity : r.duration
      const state = entry.book?.[r.id] ?? { base: takts(r), paid: 0 }
      const due = ctx.started
        ? Math.max(0, Math.min(takts(r) - state.base, limit) - state.paid)
        : 0
      const paid = state.paid + due
      zoneDelta += due * r.delta
      entry.book = { ...entry.book, [r.id]: { base: state.base, paid } }
      if (paid < limit) live.push(r)
    }
    if (live.length === 0) {
      leDelta += zoneDelta
      continue
    }
    let derived = records.filter((r) => r.derivedDynamic)
    if (derived.length > 0 && !heroCanDerive(snap)) {
      notices.push(`Ableitung übersprungen bei ${name}`)
      derived = []
    }
    const next = [...mods, ...live, ...derived]
    if (countHeroSlots({ ...meta, [HERO_EX_MODS]: next }, ctx) > MAX_HERO_EX_MOD_UI_SLOTS) {
      notices.push(`Kein freier Mod-Platz bei ${name}`)
      /* Ohne Platz wirkt die Zone nicht, also auch keine Buchung. */
      entry.book = paidBefore
      continue
    }
    leDelta += zoneDelta
    mods = next
  }
  return { mods, entries, notices, leDelta }
}

/** LE wirklich ändern; Heilung höchstens bis zum Maximum. */
function bookLe(m, delta) {
  const { le, leMax } = readHeroExpandSnapshot(m)
  const cur = Number.parseInt(le, 10)
  if (!delta || !Number.isFinite(cur)) return
  const max = Number.parseInt(leMax, 10)
  const next =
    delta > 0 && Number.isFinite(max)
      ? Math.min(cur + delta, Math.max(cur, max))
      : cur + delta
  m[HERO_EX_LE] = String(next)
  /* Offene Heldenblöcke übernehmen die neue LE. */
  m[HERO_EX_REV] = (Number(m[HERO_EX_REV]) || 0) + 1
}

const entrySignature = (entries) =>
  Object.keys(entries ?? {})
    .sort()
    .map((id) => {
      const { sig, round, nav, book } = entries[id]
      return `${id}|${sig}|${round}|${nav}|${JSON.stringify(book ?? null)}`
    })
    .join(';')

/** Hat der Held noch Spuren einer Zone, die ggf. aufzuräumen sind? */
const hasZoneState = (hero) => {
  const meta = hero.metadata[TRACKER_ITEM_META_KEY]
  return (
    Boolean(meta[ZONE_ENTRY_KEY]) ||
    readHeroExMods(meta).some((m) => isZoneModBundle(m.bundleId))
  )
}

/**
 * @param {any[]} items Szenen-Items
 * @returns {Promise<string[]>} aktuell zutreffende Hinweise
 */
export async function syncModZones(items) {
  const zones = activeZones(items)
  const heroes = items.filter((i) => i.metadata?.[TRACKER_ITEM_META_KEY])
  if (zones.length === 0 && !heroes.some(hasZoneState)) return []

  const dpi = await OBR.scene.grid.getDpi()
  const combat = getCombat()
  const ctx = {
    started: combat.started === true,
    round: combat.started ? combat.round : 1,
    navIni:
      computeHeroExModsNavIniForPrune(items, getIniTieOrder()) ?? Number.POSITIVE_INFINITY,
  }
  const notices = []
  const changes = new Map()
  for (const hero of heroes) {
    const inside = zonesForHero(hero, zones, dpi)
    if (inside.length === 0 && !hasZoneState(hero)) continue
    const plan = planHero(hero, inside, ctx)
    notices.push(...plan.notices)
    const meta = hero.metadata[TRACKER_ITEM_META_KEY]
    if (
      zoneModSignature(readHeroExMods(meta)) !== zoneModSignature(plan.mods) ||
      entrySignature(meta[ZONE_ENTRY_KEY]) !== entrySignature(plan.entries)
    ) {
      changes.set(hero.id, inside)
    }
  }
  if (changes.size === 0) return notices

  await OBR.scene.items.updateItems([...changes.keys()], (drafts) => {
    for (const d of drafts) {
      const m = d.metadata[TRACKER_ITEM_META_KEY]
      if (!m) continue
      /* Im Draft neu planen: manuelle Mods können inzwischen dazugekommen sein. */
      const { mods, entries, leDelta } = planHero(d, changes.get(d.id), ctx)
      bookLe(m, leDelta)
      if (mods.length === 0) delete m[HERO_EX_MODS]
      else m[HERO_EX_MODS] = mods
      if (Object.keys(entries).length === 0) delete m[ZONE_ENTRY_KEY]
      else m[ZONE_ENTRY_KEY] = entries
      refreshHeroModsMeta(m, ctx)
    }
  })
  return notices
}

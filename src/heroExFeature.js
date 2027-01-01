/**
 * Helden-Mod-Feature-Fassade: Lifecycle-Registrierung beim Laden.
 */
import { TRACKER_ITEM_META_KEY } from './participants.js'
import { registerAfterCombatUpdate } from './combatLifecycle.js'
import { getCombat } from './combatRoom.js'
import {
  computeHeroExModsNavIniForPrune,
  readHeroExMods,
  runHeroExModsAfterCombatUpdate,
} from './heroExMods.js'
import { advanceHeroModsAfterNav } from './heroModCombat.js'

function sceneHasHeroExMods(items) {
  if (!Array.isArray(items)) return false
  for (const it of items) {
    const m = it?.metadata?.[TRACKER_ITEM_META_KEY]
    if (!m) continue
    if (readHeroExMods(m).length > 0) return true
  }
  return false
}

registerAfterCombatUpdate(
  'heroEx',
  async (items, tieOrderIds, ctx) => {
    const pruned = await runHeroExModsAfterCombatUpdate(items, tieOrderIds, {
      currentRound: ctx.combatRound,
    })
    if (!getCombat().started) return pruned
    const advanced = await advanceHeroModsAfterNav(items, {
      round: ctx.combatRound,
      navIni:
        computeHeroExModsNavIniForPrune(items, tieOrderIds) ?? Number.POSITIVE_INFINITY,
    })
    return pruned || advanced
  },
  { when: sceneHasHeroExMods }
)

export { sceneHasHeroExMods }

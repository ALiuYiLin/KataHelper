import { PRune, SummonerSpell } from '@renderer/types'
import { defineStore } from 'pinia'

export const useGameStore = defineStore('game', {
  state: () => {
    return {
      version: '',
      /*
       * 初始值必须和类型一致：
       * - `summoner` 之前是 `{}`，`summoner.data` 是 undefined，
       *   任何 `Object.values(summoner.data)` 都会抛
       *   "Cannot convert undefined or null to object"（见 getSpellIconUrl）。
       * - `pRunes` 之前是 `{}`，而类型是数组，
       *   任何 `for (const x of pRunes)` 都会抛 "object is not iterable"。
       * 两者都在 DDragon 还没加载完时必现，所以在源头给成空值。
       */
      summoner: { data: {} } as SummonerSpell,
      pRunes: [] as PRune[]
    }
  }
})
export function getSpellIconUrl(spellId: number): string {
  const gameStore = useGameStore()
  // DDragon 的 summoner.json 还没加载完时 `summoner.data` 是 undefined，
  // 直接 Object.values 会在 render 里抛 "Cannot convert undefined or null to object"。
  const list = Object.values(gameStore.summoner?.data ?? {})
  const spell = list.find((s) => s.key === spellId.toString())
  if (spell && gameStore.version) {
    return `https://ddragon.leagueoflegends.com/cdn/${gameStore.version}/img/spell/${spell.id}.png`
  }
  return ''
}

export function getPRuneIconUrl(perkId: number): string {
  const gameStore = useGameStore()
  const rune = (gameStore.pRunes ?? []).find((p) => p.id === perkId)
  if (rune) {
    return `https://ddragon.leagueoflegends.com/cdn/img/${rune.icon}`
  }
  return ''
}
export function getItemIconUrl(itemId: number): string {
  const gameStore = useGameStore()
  if (gameStore.version) {
    return `https://ddragon.leagueoflegends.com/cdn/${gameStore.version}/img/item/${itemId}.png`
  }
  return ''
}

/**
 * 召唤师头像（DDragon 的 profileicon）。
 * 没有 iconId 或 DDragon 版本还没拿到时返回空串 —— 调用的 `Avatar` 会退回首字占位。
 */
export function getProfileIconUrl(iconId?: number): string {
  const gameStore = useGameStore()
  if (!iconId || !gameStore.version) return ''
  return `https://ddragon.leagueoflegends.com/cdn/${gameStore.version}/img/profileicon/${iconId}.png`
}

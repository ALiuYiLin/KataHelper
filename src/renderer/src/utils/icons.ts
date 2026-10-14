import { useChampionStore, useGameStore } from '@renderer/store'

/**
 * 注意：store 必须在函数内部拿。
 * 模块顶层调用 useChampionStore() 会在 app.use(pinia) 之前执行，直接抛
 * "getActivePinia() was called but there was no active Pinia"。
 */
export const getChampionIconUrl = (id: number): string => {
  const championStore = useChampionStore()
  const gameStore = useGameStore()
  const name = Object.keys(championStore.champions).find(
    (c) => championStore.champions[c]['key'] === id.toString()
  )
  if (!name || !gameStore.version) return ''
  return `https://ddragon.leagueoflegends.com/cdn/${gameStore.version}/img/champion/${name}.png`
}

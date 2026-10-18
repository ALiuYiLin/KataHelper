import { useGameStore } from '@renderer/store/game'
import { PRune, SummonerSpell } from '@renderer/types'
import { requestDdragon } from '@renderer/utils'

/**
 * 注意：store 必须在函数内部拿。
 * 模块顶层调用 useGameStore() 会在 app.use(pinia) 之前执行，直接抛
 * "getActivePinia() was called but there was no active Pinia"。
 */

/**
 * 获取游戏版本号
 */
export const getGameVersion = async <T>(): Promise<T> => {
  return requestDdragon({
    url: '/api/versions.json',
    method: 'get'
  })
}

/**
 * 获取游戏英雄数据
 */
export const getChampionInfo = async <T>(): Promise<T> => {
  const gameStore = useGameStore()
  return requestDdragon({
    url: `/cdn/${gameStore.version}/data/zh_CN/champion.json`,
    method: 'get'
  })
}

/**
 * 获取**单个英雄的详情**（`champion/{别名}.json`）。
 *
 * 为什么需要它：技能图标（Q/W/E/R）的文件名**不能靠别名拼**——
 * 实测 173 个英雄里只有 111 个能拼对（艾尼维亚 Q = `FlashFrost.png`、
 * 亚索 Q = `YasuoQ1Wrapper.png`）。唯一可靠来源是详情 JSON 的
 * `spells[0..3].image.full`（见 docs/image-resources.md §4.5）。
 * 每个 10~30 KB，按需拉 + 内存缓存，不要全量预取。
 */
export const getChampionDetail = async <T>(alias: string): Promise<T> => {
  const gameStore = useGameStore()
  return requestDdragon({
    url: `/cdn/${gameStore.version}/data/zh_CN/champion/${alias}.json`,
    method: 'get'
  })
}

/**
 * 获取召唤师技能数据
 */
export const getSummonerSpell = async (): Promise<SummonerSpell> => {
  const gameStore = useGameStore()
  return requestDdragon({
    url: `/cdn/${gameStore.version}/data/zh_CN/summoner.json`,
    method: 'get'
  })
}

/**
 * 获取符文
 */
export const getPRunes = async (): Promise<PRune[]> => {
  return requestDdragon({
    url: `/cdn/15.16.1/data/zh_CN/runesReforged.json`,
    method: 'get'
  })
}

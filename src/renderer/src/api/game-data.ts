import { LcuChampionSummary, LcuItem } from '@renderer/types/lcu'
import { request } from '@renderer/utils'

/**
 * LCU 自带的游戏数据（本地资源，跟客户端版本天然一致，不依赖外网）。
 *
 * 注意：这些数据里的图片路径（如 `/lol-game-data/assets/v1/champion-icons/1.png`）指向 LCU 端口，
 * 而 `index.html` 的 CSP 目前只允许 ddragon 的图片，所以**图片仍走 DDragon**，
 * 这里只取数据（中文名、英文别名、装备金币等）。
 */
export const getLcuChampionSummary = async (): Promise<LcuChampionSummary[]> =>
  request({
    url: '/lol-game-data/assets/v1/champion-summary.json',
    method: 'get'
  })

/** 全部装备（实测 870 条，含 priceTotal 金币与 iconPath） */
export const getLcuItems = async (): Promise<LcuItem[]> =>
  request({
    url: '/lol-game-data/assets/v1/items.json',
    method: 'get'
  })

/** 单个英雄的详细数据（含技能、皮肤、位置等） */
export const getLcuChampionDetail = async (championId: number): Promise<Record<string, unknown>> =>
  request({
    url: `/lol-game-data/assets/v1/champions/${championId}.json`,
    method: 'get'
  })

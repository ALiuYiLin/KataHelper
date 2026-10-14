import { LolPerkPage, RecommendedPerkPage } from '@renderer/types/lcu'
import { request } from '@renderer/utils'

/** 我的符文页 */
export const getPerkPages = async (): Promise<LolPerkPage[]> =>
  request({
    url: '/lol-perks/v1/pages',
    method: 'get'
  })

/** 当前选中的符文页 */
export const getCurrentPerkPage = async (): Promise<LolPerkPage> =>
  request({
    url: '/lol-perks/v1/currentpage',
    method: 'get'
  })

/**
 * 官方推荐符文（实测可用：112 中路 3 套，含 keystone / perks / primaryPerkStyleId）。
 * position 用大写的英文位置，如 MIDDLE / TOP / JUNGLE / BOTTOM / UTILITY。
 */
export const getRecommendedPerkPages = async (
  championId: number,
  position: string,
  mapId = 11
): Promise<RecommendedPerkPage[]> =>
  request({
    url: `/lol-perks/v1/recommended-pages/champion/${championId}/position/${position}/map/${mapId}`,
    method: 'get'
  })

/** 可选的符文风格（主系/副系） */
export const getPerkStyles = async <T = unknown>(): Promise<T> =>
  request({
    url: '/lol-perks/v1/styles',
    method: 'get'
  })

/**
 * 一键导入符文页。
 * 直接把 current 设成 true，客户端创建后立刻切过去（社区通行做法，比"先建页再切页"稳）。
 *
 * ⚠️ 自定义符文页有**上限**（国服实测这个号只有 2 页，`inventory.canAddCustomPage = false`），
 * 页数满了再 POST 会 400 `Max pages reached` —— 这种情况要走 `updateRunePage` 覆盖已有页。
 */
export const importRunePage = async (page: {
  name: string
  primaryStyleId: number
  subStyleId: number
  selectedPerkIds: number[]
}): Promise<LolPerkPage> =>
  request({
    url: '/lol-perks/v1/pages',
    method: 'post',
    data: { ...page, current: true }
  })

/** 符文页数量信息：canAddCustomPage=false 表示已到上限，不能再 POST 新建 */
export interface PerkInventory {
  canAddCustomPage?: boolean
  customPageCount?: number
  ownedPageCount?: number
}

export const getPerkInventory = async (): Promise<PerkInventory> =>
  request({
    url: '/lol-perks/v1/inventory',
    method: 'get'
  })

/** 覆盖更新已有符文页（**页数满了也能用**，实测返回 201，不新增页） */
export const updateRunePage = async (
  id: number,
  page: {
    name: string
    primaryStyleId: number
    subStyleId: number
    selectedPerkIds: number[]
  }
): Promise<LolPerkPage> =>
  request({
    url: `/lol-perks/v1/pages/${id}`,
    method: 'put',
    data: { ...page, current: true }
  })

/** 切到已有符文页 */
export const setCurrentPerkPage = async (id: number): Promise<unknown> =>
  request({
    url: '/lol-perks/v1/currentpage',
    method: 'put',
    data: id
  })

/** 让客户端按推荐自动选符文 */
export const autoSelectRecommendedRunes = async (): Promise<unknown> =>
  request({
    url: '/lol-perks/v1/rune-recommender-auto-select',
    method: 'post',
    data: {}
  })

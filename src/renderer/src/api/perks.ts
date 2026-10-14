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

import { ChampSelectSession, ChampSelectTimer, LcuChampionSummary } from '@renderer/types/lcu'
import { LcuResponse, request } from '@renderer/utils'

/**
 * 选人会话。
 * **不在选人状态时 status = 404**（data 为 null），这不是错误，要当正常状态处理。
 */
export const getChampSelectSession = async (): Promise<LcuResponse<ChampSelectSession>> => {
  // 走主进程的移植端点类（champ-select.getSession）；不在选人时 status = 404
  const result = await window.api.lcuChampSelect('session')
  return { status: result.status, data: result.data as ChampSelectSession } as LcuResponse<ChampSelectSession>
}

/** 选人计时器（剩余秒数比 session.timer 更即时） */
export const getChampSelectTimer = async (): Promise<LcuResponse<ChampSelectTimer>> => {
  const result = await window.api.lcuChampSelect('timer')
  return { status: result.status, data: result.data as ChampSelectTimer } as LcuResponse<ChampSelectTimer>
}

/** 英雄网格：自带 masteryLevel / masteryPoints / freeToPlay / disabled（实测 251 条） */
export const getChampSelectGridChampions = async (): Promise<LcuResponse<LcuChampionSummary[]>> => {
  const result = await window.api.lcuChampSelect('grid')
  return { status: result.status, data: result.data as LcuChampionSummary[] } as LcuResponse<LcuChampionSummary[]>
}

/** 当前可选的英雄 id */
export const getPickableChampionIds = async (): Promise<LcuResponse<number[]>> => {
  const result = await window.api.lcuChampSelect('pickable')
  return { status: result.status, data: result.data as number[] } as LcuResponse<number[]>
}

/** 当前可禁用的英雄 id */
export const getBannableChampionIds = async (): Promise<LcuResponse<number[]>> => {
  const result = await window.api.lcuChampSelect('bannable')
  return { status: result.status, data: result.data as number[] } as LcuResponse<number[]>
}

/** 改选人动作（预选/确认）；actionId、字段都来自 session.actions */
export const patchChampSelectAction = async (
  actionId: number,
  data: { championId?: number; completed?: boolean }
): Promise<unknown> =>
  request({
    url: `/lol-champ-select/v1/session/actions/${actionId}`,
    method: 'patch',
    data
  })

/** 锁定/完成选人动作 */
export const completeChampSelectAction = async (actionId: number): Promise<unknown> =>
  request({
    url: `/lol-champ-select/v1/session/actions/${actionId}/complete`,
    method: 'post',
    data: {}
  })

/** 预选自己的英雄（改召唤师技能同理） */
export const setMyChampSelectSelection = async (selection: {
  championId?: number
  spell1Id?: number
  spell2Id?: number
  selectedSkinId?: number
  wardSkinId?: number
}): Promise<unknown> =>
  request({
    url: '/lol-champ-select/v1/session/my-selection',
    method: 'patch',
    data: selection
  })

import { ReadyCheck } from '@renderer/types/lcu'
import { LcuResponse, lcuGet, request } from '@renderer/utils'

/** 准备确认状态；不在排队/确认阶段时 status = 404（正常状态，不是错误） */
export const getReadyCheck = (): Promise<LcuResponse<ReadyCheck>> =>
  lcuGet<ReadyCheck>('/lol-matchmaking/v1/ready-check')

/** 接受对局（自动化页「自动接受对局」的真实动作） */
export const acceptReadyCheck = async (): Promise<unknown> =>
  request({
    url: '/lol-matchmaking/v1/ready-check/accept',
    method: 'post',
    data: {}
  })

/** 拒绝对局 */
export const declineReadyCheck = async (): Promise<unknown> =>
  request({
    url: '/lol-matchmaking/v1/ready-check/decline',
    method: 'post',
    data: {}
  })

/** 匹配搜索状态；未在匹配时 404 */
export const getMatchmakingSearch = (): Promise<LcuResponse<unknown>> =>
  lcuGet<unknown>('/lol-matchmaking/v1/search')

/** 取消匹配 */
export const cancelMatchmakingSearch = async (): Promise<unknown> =>
  request({
    url: '/lol-matchmaking/v1/search',
    method: 'delete'
  })

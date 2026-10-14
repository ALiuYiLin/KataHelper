import { LolChampionMastery } from '@renderer/types/lcu'
import { request } from '@renderer/utils'

/** 自己每个英雄的熟练度（实测 170 条：等级/点数/最高评分/最近使用） */
export const getLocalChampionMastery = async (): Promise<LolChampionMastery[]> =>
  request({
    url: '/lol-champion-mastery/v1/local-player/champion-mastery',
    method: 'get'
  })

/** 总熟练度分（实测返回数字，如 863） */
export const getChampionMasteryScore = async (): Promise<number> =>
  request({
    url: '/lol-champion-mastery/v1/local-player/champion-mastery-score',
    method: 'get'
  })

/** 某个玩家最熟练的几个英雄 */
export const getChampionMasteryTop = async <T = unknown>(puuid: string, count = 3): Promise<T> =>
  request({
    url: `/lol-champion-mastery/v1/${puuid}/champion-mastery/top`,
    method: 'post',
    params: { count }
  })

/**
 * 批量侦查多个玩家的熟练度（选人页看每个玩家的常用英雄）。
 * ⚠️ body 结构没在文档里写清、本机也没实测过，调用处要 try/catch 兜底。
 */
export const scoutingChampionMastery = async <T = unknown>(puuids: string[]): Promise<T> =>
  request({
    url: '/lol-champion-mastery/v1/scouting',
    method: 'post',
    data: { puuids }
  })

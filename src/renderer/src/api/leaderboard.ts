import {
  ApexLeague,
  BulkTier,
  RankedLpNotification,
  SocialLeaderboardData
} from '@renderer/types/lcu'
import { LcuResponse, lcuGet, lcuVector, request } from '@renderer/utils'

/**
 * 王者/宗师/大师榜单（实测可用）。
 * 榜单在 `divisions[0].standings`，每人带 position / leaguePoints / wins / losses / puuid。
 * 注意：`/lol-leaderboard/v1/*` 在国服返回 LEADERBOARD_NOT_AVAILABLE，不要用它。
 */
export const getApexLeague = async (queueType: string, tier: string): Promise<ApexLeague> =>
  request({
    url: `/lol-ranked/v1/apex-leagues/${queueType}/${tier}`,
    method: 'get'
  })

/** 我所在段位的榜单（含同段位玩家列表） */
export const getLeagueLadders = async (puuid: string): Promise<ApexLeague[]> =>
  request({
    url: `/lol-ranked/v1/league-ladders/${puuid}`,
    method: 'get'
  })

/** 好友/社交排行榜：名次、段位、LP、胜场、在线状态（实测 45 行） */
export const getSocialLeaderboard = async (
  queueType = 'RANKED_SOLO_5x5'
): Promise<SocialLeaderboardData> =>
  request({
    url: '/lol-social-leaderboard/v1/social-leaderboard-data',
    method: 'get',
    params: { queueType }
  })

/** 好友榜下次刷新时间 */
export const getSocialLeaderboardNextUpdate = async (queueType: string): Promise<number> =>
  request({
    url: '/lol-social-leaderboard/v1/leaderboard-next-update-time',
    method: 'get',
    params: { queueType }
  })

/** 哪些队列有天梯（实测 ["RANKED_SOLO_5x5","RANKED_FLEX_SR","RANKED_TFT",...]） */
export const getChallengerLaddersEnabled = async (): Promise<string[]> =>
  request({
    url: '/lol-ranked/v1/challenger-ladders-enabled',
    method: 'get'
  })

/**
 * 批量查一批人的段位（选人页 10 人 / 对局队友）。
 * vector 参数必须传 JSON 数组，lcuVector 负责这个格式。
 */
export const getBulkTiers = async (
  summonerIds: number[],
  queueTypes: string[] = ['RANKED_SOLO_5x5']
): Promise<BulkTier[]> =>
  request({
    url: '/lol-ranked/v2/tiers',
    method: 'get',
    params: {
      summonerIds: lcuVector(summonerIds),
      queueTypes: lcuVector(queueTypes)
    }
  })

/** LP 变化通知；204（data 为 null）表示当前没有变化 —— 可以用来攒 LP 历史 */
export const getLpChangeNotification = (): Promise<LcuResponse<RankedLpNotification>> =>
  lcuGet<RankedLpNotification>('/lol-ranked/v1/current-lp-change-notification')

import { lcu } from '@10coding/kata-lcu/renderer'
import { request, lcuVector } from '@renderer/utils'
import { SummonerIdAndIcon, SummonerIdAndName, SummonerProfile } from '@renderer/types/lcu'

/**
 * 当前用户信息
 */
export const getCurrentSummoner = async <T>(): Promise<T> => {
  // 走主进程的移植端点类（LeagueClientHttpApiAxiosHelper.summoner），
  // 不再是渲染层自己拼 LCU REST 路径
  const result = (await lcu.summoner()) as { summoner: T | null; error?: string }
  if (!result?.summoner) throw new Error(result?.error ?? '拿不到当前召唤师')
  return result.summoner
}

/**
 * 按「名字#编号」查召唤师（实测：**必须带 #tagLine**，只传名字会报 422）
 */
export const getSummonerByName = async (nameWithTag: string): Promise<SummonerProfile> =>
  request({
    url: '/lol-summoner/v1/summoners',
    method: 'get',
    params: { name: nameWithTag }
  })

/** 按别名（gameName + tagLine）解析 */
export const lookupAlias = async (
  gameName: string,
  tagLine: string
): Promise<{ alias: { gameName: string; tagLine: string }; puuid: string }> =>
  request({
    url: '/lol-summoner/v1/alias/lookup',
    method: 'get',
    params: { gameName, tagLine }
  })

/** 按 puuid 查单个召唤师 */
export const getSummonerByPuuid = async (puuid: string): Promise<SummonerProfile> =>
  request({
    url: `/lol-summoner/v2/summoners/puuid/${puuid}`,
    method: 'get'
  })

/** 批量取名字（选人页/对局里的 10 个人，一次请求） */
export const getSummonerNamesByPuuids = async (puuids: string[]): Promise<SummonerIdAndName[]> =>
  request({
    url: '/lol-summoner/v2/summoner-names-by-puuids',
    method: 'get',
    params: { puuids: lcuVector(puuids) }
  })

/**
 * 批量取召唤师资料（**带 gameName**）。
 *
 * ⚠️ 坑：`/lol-summoner/v2/summoner-names-by-puuids` 在国服返回的 `displayName` 是空字符串，
 * 拿不到名字；要批量拿名字必须用这个接口，body 是**裸 JSON 数组**（不是 `{puuids:[...]}`）：
 *   POST /lol-summoner/v2/summoners/puuid  ["puuid1","puuid2"]
 */
export const getSummonersByPuuids = async (puuids: string[]): Promise<SummonerProfile[]> =>
  request({
    url: '/lol-summoner/v2/summoners/puuid',
    method: 'post',
    data: puuids
  })

/** 批量按 summonerId 取资料（query 里的数组要用 JSON 格式，见 lcuVector） */
export const getSummonersByIds = async (ids: number[]): Promise<SummonerProfile[]> =>
  request({
    url: '/lol-summoner/v2/summoners',
    method: 'get',
    params: { ids: lcuVector(ids) }
  })

/** 批量取头像 id */
export const getSummonerIconsByPuuids = async (puuids: string[]): Promise<SummonerIdAndIcon[]> =>
  request({
    url: '/lol-summoner/v2/summoner-icons-by-puuids',
    method: 'get',
    params: { puuids: lcuVector(puuids) }
  })

/**
 * puuid → profileIconId 的批量映射（调用方自己拿 `getProfileIconUrl` 拼 URL）。
 *
 * 实测 `summoner-icons-by-puuids` 一次只能接受约 20 个 puuid，再多会
 * `400 Invalid request line`（URL 太长），所以这里按 20 个一片分块取。
 */
export async function getSummonerIconMap(puuids: string[]): Promise<Record<string, number>> {
  const unique = [...new Set(puuids.filter(Boolean))]
  const map: Record<string, number> = {}
  const CHUNK = 20
  for (let i = 0; i < unique.length; i += CHUNK) {
    const icons = await getSummonerIconsByPuuids(unique.slice(i, i + CHUNK))
    for (const item of icons ?? []) {
      if (item?.puuid && item.profileIconId) map[item.puuid] = item.profileIconId
    }
  }
  return map
}

import { useConfigStore } from '@renderer/store/config'
import type { SgpResponse } from '../../../main/utils/sgp'
import type {
  SgpGameDetailsLol,
  SgpGameSummaryLol,
  SgpMatchHistoryLol
} from '../../../shared/sgp/types/match-history'

/**
 * SGP（客户端 → 后端的私有 HTTP）的渲染层入口。
 *
 * 端口 / token / 大区都从 [`config store`](../store/config.ts) 带过去，
 * **真正的 token 交换与主机选择在主进程**（`src/main/utils/sgp.ts`），
 * 所以这里拿不到也传不出 SGP 的 Bearer token。
 *
 * 端点能力、坑、实测数据见 [`docs/sgp-data-source.md`](../../../docs/sgp-data-source.md)。
 */

export type SgpTokenType = 'entitlements' | 'league-session'

export interface SgpCallOptions {
  tokenType?: SgpTokenType
  method?: 'GET' | 'POST'
  query?: Record<string, string | number | boolean | undefined>
  body?: unknown
  /** 跨区查询时才传（如 `TENCENT_HN10`）；不传就用当前客户端的大区 */
  sgpServerId?: string
}

/** 通用请求；**永远不抛**，失败以 `{status: 0, error}` 返回 */
export const sgpRequest = async <T = unknown>(
  path: string,
  options: SgpCallOptions = {}
): Promise<SgpResponse & { data: T | null }> => {
  const configStore = useConfigStore()
  const appPort = configStore.appPort.value
  const remotingAuthToken = configStore.remotingAuthToken.value
  if (!appPort || !remotingAuthToken) {
    return { status: 0, data: null, error: '未连接英雄联盟客户端' }
  }
  const result = (await window.api.sgpRequest({
    appPort,
    remotingAuthToken,
    platformId: configStore.platformId.value,
    sgpServerId: options.sgpServerId,
    tokenType: options.tokenType ?? 'league-session',
    method: options.method,
    path,
    query: options.query,
    body: options.body
  })) as SgpResponse
  return { ...result, data: (result.data ?? null) as T | null }
}

/* ------------------------------------------------------------------ 战绩 */

export interface SgpMatchHistoryQuery {
  startIndex?: number
  count?: number
  /** 队列标签用 `q_420` 这种形式；裸 `420` 会返回 0 局（实测） */
  tag?: string
  tagsQueryType?: 'AND' | 'OR'
  sgpServerId?: string
}

/** 任意玩家的战绩列表（`match-history-query/v1`，一次最多 100 局，可翻页） */
export const sgpGetMatchHistorySummary = <T = SgpMatchHistoryLol>(
  puuid: string,
  query: SgpMatchHistoryQuery = {}
): Promise<SgpResponse & { data: T | null }> =>
  sgpRequest<T>(`/match-history-query/v1/products/lol/player/${puuid}/SUMMARY`, {
    tokenType: 'entitlements',
    query: {
      startIndex: query.startIndex,
      count: query.count,
      tag: query.tag,
      tagsQueryType: query.tagsQueryType
    },
    sgpServerId: query.sgpServerId
  })

/** 单局摘要（含 156 个字段的 participants / teams.objectives） */
export const sgpGetGameSummary = <T = SgpGameSummaryLol>(
  gameId: number,
  sgpServerId?: string
): Promise<SgpResponse & { data: T | null }> =>
  sgpRequest<T>(`/match-history-query/v1/products/lol/{subId}_${gameId}/SUMMARY`, {
    tokenType: 'entitlements',
    sgpServerId
  })

/** 单局详情（含完整时间轴：技能加点 / 出装 / 视野 / 每分钟伤害与控制） */
export const sgpGetGameDetails = <T = SgpGameDetailsLol>(
  gameId: number,
  sgpServerId?: string
): Promise<SgpResponse & { data: T | null }> =>
  sgpRequest<T>(`/match-history-query/v1/products/lol/{subId}_${gameId}/DETAILS`, {
    tokenType: 'entitlements',
    sgpServerId
  })

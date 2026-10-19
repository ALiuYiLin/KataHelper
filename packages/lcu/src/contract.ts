/**
 * LCU 包的契约：命名空间 + 10 个方法 + 结果类型。
 *
 * 注意：这里**不含凭据**。token 只在主进程里流通，渲染层只能拿到端点结果。
 */

export const NS = 'lcu'

/** 统一的 LCU 读/写结果（`status: 0` = 请求本身失败，404 = 当前没有这个上下文） */
export interface LcuResult<T = unknown> {
  status: number
  data: T | null
  error?: string
}

export type LcuWriteMethod = 'PATCH' | 'POST' | 'PUT' | 'DELETE'

export type ChampSelectKind = 'session' | 'grid' | 'pickable' | 'bannable' | 'timer'

export interface SummonerResult {
  summoner: unknown
  error?: string
}

export interface GameflowResult {
  phase: string
  error?: string
}

export interface LcuContract {
  /** 通用 GET（端点类没覆盖的路径用） */
  get(path: string, params?: Record<string, unknown>): Promise<LcuResult>
  /** 通用写（选人改动作 / 完成 / 改我的选择） */
  write(method: LcuWriteMethod, path: string, body?: unknown): Promise<LcuResult>
  /** 当前召唤师（移植的端点类） */
  summoner(): Promise<SummonerResult>
  /** 对局阶段，已去掉 LCU 返回的引号 */
  gameflow(): Promise<GameflowResult>
  champSelect(kind: ChampSelectKind): Promise<LcuResult>
  matchesCurrent(): Promise<LcuResult>
  matches(puuid: string, begIndex: number, endIndex: number): Promise<LcuResult>
  gameDetail(gameId: number): Promise<LcuResult>
  gameTimeline(gameId: number): Promise<LcuResult>
  /** 弹目录选择框选英雄联盟安装目录，取消返回 null */
  pickPath(): Promise<string | null>
}

export const METHODS = [
  'get',
  'write',
  'summoner',
  'gameflow',
  'champSelect',
  'matchesCurrent',
  'matches',
  'gameDetail',
  'gameTimeline',
  'pickPath'
] as const

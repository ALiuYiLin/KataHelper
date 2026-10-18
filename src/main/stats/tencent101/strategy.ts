/**
 * 国服 101 数据站的**推荐出装 / 推荐符文**。
 *
 * 从 `main/stats/tencent101.ts` 拆出来的（原第 343–662 行）。和「统计榜」共用
 * `./http` 里的 axios 实例与 `HERO_ID_OFFSET`；版本号接口走同域名的另一个路径。
 */
import axios from 'axios'
import { CACHE_TTL_MS, http } from './http'

/** 站点 UI 的段位档：26 = 翡翠+（实测可用，也是站点默认档） */
export const DEFAULT_ITIER = 26

/** 版本名缓存（6 小时；版本号一天也不会变） */
let versionCache: { name: string; fetchedAt: number } | null = null

async function fetchVersionName(): Promise<string> {
  if (versionCache && Date.now() - versionCache.fetchedAt < CACHE_TTL_MS) return versionCache.name
  const res = await axios.get('https://mlol.qt.qq.com/go/database/versionlist', {
    params: { zone: 'lol' },
    timeout: 12000,
    headers: { 'User-Agent': http.defaults.headers['User-Agent'], Referer: 'https://101.qq.com/' }
  })
  const list = res.data?.data
  const name = Array.isArray(list) ? String(list[0]?.name ?? '') : ''
  if (!name) throw new Error('拿不到国服版本名（database/versionlist）')
  versionCache = { name, fetchedAt: Date.now() }
  return name
}

/** 取 strategy 系接口的原始数据串：`data.result` 或 `data._fieldValues.R*` 二选一 */
async function fetchStrategy(
  path: string,
  params: Record<string, string | number>
): Promise<string> {
  const res = await http.get(path, { params })
  const payload = res.data?.data
  const result = payload?.result
  if (typeof result === 'string' && result) return result
  const fields = payload?._fieldValues
  if (fields && typeof fields === 'object') {
    for (const value of Object.values(fields)) {
      if (typeof value === 'string' && value) return value
    }
  }
  throw new Error(res.data?.message || res.data?.msg || '国服策略接口返回空数据')
}

export interface BuildPhase {
  /** 装备 id；初始装会重复（如 2003,2003 表示两瓶药） */
  ids: number[]
  /** 选取率 % */
  pickRate: number
  /** 胜率 % */
  winRate: number
}

export interface ChampionBuildResult {
  ok: boolean
  championId: number
  lane: string
  version: string
  /** 数据日期（接口的 dtstatdate，形如 20261013） */
  statDate: string
  starting?: BuildPhase
  shoes: BuildPhase[]
  core: BuildPhase[]
  fourth: BuildPhase[]
  fifth: BuildPhase[]
  sixth: BuildPhase[]
  error?: string
}

export interface RuneRecommendation {
  /** 基石符文 id */
  keystone: number
  /** 101 的系别码（jj/jm/qd/ws…），仅用于展示；导入时用 perkId 反查真实 styleId */
  styleCode: string
  /** 完整符文序列（4 主系 + 2 副系 + 3 属性碎片） */
  perkIds: number[]
  pickRate: number
  winRate: number
  /** 样本场次 */
  games: number
}

export interface ChampionRunesResult {
  ok: boolean
  championId: number
  lane: string
  version: string
  statDate: string
  runes: RuneRecommendation[]
  error?: string
}

/** `6655,4645,3157_1_15.19_53.98#...` → BuildPhase[]（按第 2 段的排名升序） */
function parseBuildPhases(raw: string | undefined): BuildPhase[] {
  if (!raw) return []
  const rows: { rank: number; phase: BuildPhase }[] = []
  for (const item of raw.split('#')) {
    const parts = item.split('_')
    if (parts.length < 3) continue
    const ids = parts[0]
      .split(',')
      .map((id) => Number(id))
      .filter((id) => Number.isFinite(id) && id > 0)
    if (!ids.length) continue
    rows.push({
      rank: Number(parts[1]) || 0,
      phase: {
        ids,
        pickRate: Number(parts[2]) || 0,
        winRate: Number(parts[3]) || 0
      }
    })
  }
  return rows.sort((a, b) => a.rank - b.rank).map((row) => row.phase)
}

/**
 * `1_8112_ws_8112,8139,..._23.43_45.82_12153#10_8229_jj_...#...` → RuneRecommendation[]
 *
 * ⚠️ 实测这些分段**不是按排名排列的**（字符串里先出现 `10_`、`11_`、`12_` 再出现 `1_`、`2_`…），
 * 所以必须按第 1 段的排名排序 —— 否则会把选取率 0.89% 的冷门符文当成第一推荐
 * （真正的第一名是选取 23.43% / 12153 场的那套）。
 */
function parseRuneRows(raw: string | undefined): RuneRecommendation[] {
  if (!raw) return []
  const rows: { rank: number; rune: RuneRecommendation }[] = []
  for (const item of raw.split('#')) {
    const parts = item.split('_')
    if (parts.length < 6) continue
    const perkIds = parts[3]
      .split(',')
      .map((id) => Number(id))
      .filter((id) => Number.isFinite(id) && id > 0)
    if (!perkIds.length) continue
    rows.push({
      rank: Number(parts[0]) || 0,
      rune: {
        keystone: Number(parts[1]) || perkIds[0],
        styleCode: parts[2] || '',
        perkIds,
        pickRate: Number(parts[4]) || 0,
        winRate: Number(parts[5]) || 0,
        games: Number(parts[6]) || 0
      }
    })
  }
  return rows.sort((a, b) => a.rank - b.rank).map((row) => row.rune)
}

/** 推荐出装 + 推荐符文（一次 IPC 取回，渲染层少跑一趟） */
export interface ChampionStrategyBundle {
  build: ChampionBuildResult
  runes: ChampionRunesResult
}

export async function getChampionStrategy(options: {
  championId: number
  lane?: string
  itier?: number
}): Promise<ChampionStrategyBundle> {
  const [build, runes] = await Promise.all([getChampionBuild(options), getChampionRunes(options)])
  return { build, runes }
}

const strategyCache = new Map<
  string,
  { at: number; build?: ChampionBuildResult; runes?: ChampionRunesResult }
>()

/**
 * LCU 的 `assignedPosition` 是 `top/jungle/middle/bottom/utility`，
 * 而 101 站点只认 `TOP/JUNGLE/MIDDLE/BOTTOM/SUPPORT`（**`UTILITY`/`ADC`/`MID` 都会返回空**，
 * 本机实测：MIDDLE 12 套 / TOP 12 / BOTTOM 12 / SUPPORT 11 / JUNGLE 4，而 MID/ADC/UTILITY/ALL 全部空）。
 * 这里做一次别名归一，避免把 LCU 的叫法直接丢给站点。
 */
const LANE_ALIASES: Record<string, string> = {
  TOP: 'TOP',
  JUNGLE: 'JUNGLE',
  MID: 'MIDDLE',
  MIDDLE: 'MIDDLE',
  BOTTOM: 'BOTTOM',
  BOT: 'BOTTOM',
  ADC: 'BOTTOM',
  UTILITY: 'SUPPORT',
  SUP: 'SUPPORT',
  SUPPORT: 'SUPPORT'
}

/** 站点支持的 5 个分路（按推荐顺序，用于「分路没给」或「给了但不认」时的兜底） */
const LANE_FALLBACK: string[] = ['MIDDLE', 'TOP', 'JUNGLE', 'BOTTOM', 'SUPPORT']

function laneKey(lane?: string): string {
  const raw = (lane ?? '').toUpperCase()
  return LANE_ALIASES[raw] ?? ''
}

/** 本次要试的分路序列：给了合法分路就只试它，否则按兜底顺序试 */
function laneCandidates(lane?: string): string[] {
  const key = laneKey(lane)
  return key ? [key] : [...LANE_FALLBACK]
}

/** 推荐出装（国服 · 站点段位档） */
export async function getChampionBuild(options: {
  championId: number
  lane?: string
  itier?: number
}): Promise<ChampionBuildResult> {
  const itier = options.itier ?? DEFAULT_ITIER
  const candidates = laneCandidates(options.lane)
  const key = `${options.championId}|${candidates.join(',')}|${itier}|build`
  const cached = strategyCache.get(key)
  if (cached && Date.now() - cached.at < CACHE_TTL_MS && cached.build) return cached.build

  const base = {
    ok: false,
    championId: options.championId,
    lane: candidates[0],
    version: '',
    statDate: ''
  }
  let lastError = ''
  let version = ''
  try {
    version = await fetchVersionName()
  } catch (error) {
    lastError = (error as Error).message
  }
  // 逐个分路试：站点对不认的分路返回「空数据」而不是报错，所以要换下一个
  if (version) {
    for (const lane of candidates) {
      try {
        const raw = await fetchStrategy('/lol_101strategy_build', {
          itier,
          version_id: version,
          lane,
          championid: options.championId
        })
        const parsed = JSON.parse(raw) as Record<string, string>
        const result: ChampionBuildResult = {
          ok: true,
          championId: options.championId,
          lane,
          version,
          statDate: String(parsed.dtstatdate ?? ''),
          starting: parseBuildPhases(parsed.starting_details)[0],
          shoes: parseBuildPhases(parsed.shoes_details),
          core: parseBuildPhases(parsed.core_details),
          fourth: parseBuildPhases(parsed.forth_details),
          fifth: parseBuildPhases(parsed.fifth_details),
          sixth: parseBuildPhases(parsed.sixth_details)
        }
        strategyCache.set(key, { at: Date.now(), build: result })
        return result
      } catch (error) {
        lastError = (error as Error).message
      }
    }
  }
  return {
    ...base,
    version,
    shoes: [],
    core: [],
    fourth: [],
    fifth: [],
    sixth: [],
    error: lastError || '国服策略接口返回空数据'
  }
}

/** 推荐符文（国服 · 站点段位档，带选取率/胜率/场次） */
export async function getChampionRunes(options: {
  championId: number
  lane?: string
  itier?: number
}): Promise<ChampionRunesResult> {
  const itier = options.itier ?? DEFAULT_ITIER
  const candidates = laneCandidates(options.lane)
  const key = `${options.championId}|${candidates.join(',')}|${itier}|runes`
  const cached = strategyCache.get(key)
  if (cached && Date.now() - cached.at < CACHE_TTL_MS && cached.runes) return cached.runes

  const base = {
    ok: false,
    championId: options.championId,
    lane: candidates[0],
    version: '',
    statDate: '',
    runes: []
  }
  let lastError = ''
  let version = ''
  try {
    version = await fetchVersionName()
  } catch (error) {
    lastError = (error as Error).message
  }
  // 同 build：不认的分路返回空数据，换下一个
  if (version) {
    for (const lane of candidates) {
      try {
        const raw = await fetchStrategy('/lol_101strategy_runeinfo', {
          itier,
          version_id: version,
          lane,
          championid: options.championId
        })
        const parsed = JSON.parse(raw) as Record<string, string>
        const result: ChampionRunesResult = {
          ok: true,
          championId: options.championId,
          lane,
          version,
          statDate: String(parsed.dtstatdate ?? ''),
          runes: parseRuneRows(parsed.rune_top_details)
        }
        strategyCache.set(key, { at: Date.now(), runes: result })
        return result
      } catch (error) {
        lastError = (error as Error).message
      }
    }
  }
  return { ...base, version, error: lastError || '国服策略接口返回空数据' }
}

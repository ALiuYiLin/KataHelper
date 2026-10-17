import { app } from 'electron'
import { mkdir, readFile, writeFile } from 'fs/promises'
import { dirname, join } from 'path'
import axios from 'axios'

/**
 * 英雄统计（胜率 / 登场率 / Ban 率 / 梯队）—— 国服官方数据站 101.qq.com
 *
 * 数据来源是腾讯官方数据站（101.qq.com）页面里内联的 `ZMProjectConfig.ZMSERVICE`
 * （= https://mlol.qt.qq.com），前端调的就是下面这两个接口。实测（2026-10-14）：
 *
 *   GET /go/battle_info/odp_proxy/jade_hero_rank?lane=all&itier=255
 *     → data.result 是一个 JSON 字符串，含 4 个榜单 + dtstatdate：
 *        winrate_top_hero_list / pickrate_top_hero_list / bannedrate_top_hero_list / tierscore_top_hero_list
 *        每行："排名|heroId|胜率%|登场率%|Ban率%|梯队|名次变化"，以 # 分隔
 *        lane=all 时 77 行；lane 取 all/top/jungle/middle/bottom/support
 *   GET /go/battle_info/odp_proxy/jade_hero_lane?lane=all&itype=255
 *     → hero_lane_list："heroId_位置;位置#..."
 *
 * 关键换算：heroId = 60000 + Riot championId（用 DDragon 全量对过，77/77 吻合）
 *
 * 拿不到的：对局数、历史区间（dtstatdate 参数不生效，只返回当日 T-1 一份快照）。
 * 所以「胜率涨跌」和「近 7 日走势」由**本地每日快照**算出来 —— 第一次运行没有历史，
 * 就如实返回 null / 空数组，让 UI 显示占位符，而不是编一个数。
 */

const BASE = 'https://mlol.qt.qq.com/go/battle_info/odp_proxy'
const HERO_ID_OFFSET = 60000
/** 官方数据是按天统计的（dtstatdate 是 T-1），6 小时缓存完全够 */
const CACHE_TTL_MS = 6 * 60 * 60 * 1000
/** 近 7 日走势取最近 7 个有数据的日期 */
const HISTORY_DAYS = 7
/** 本地最多保留多少天的历史 */
const HISTORY_KEEP_DAYS = 21

export type StatsLane = 'all' | 'top' | 'jungle' | 'middle' | 'bottom' | 'support'
export type StatsSort = 'win' | 'pick' | 'ban' | 'tier'

const SORTS: StatsSort[] = ['win', 'pick', 'ban', 'tier']

/** 榜单 key ↔ 排序方式的对应关系 */
const LIST_KEY: Record<StatsSort, string> = {
  win: 'winrate_top_hero_list',
  pick: 'pickrate_top_hero_list',
  ban: 'bannedrate_top_hero_list',
  tier: 'tierscore_top_hero_list'
}

interface RankRow {
  /** 该榜单内的名次 */
  rank: number
  championId: number
  winRate: number
  pickRate: number
  banRate: number
  tier: string
  /** 名次变化（API 原生字段，正数=上升） */
  rankChange: number
}

interface LanePayload {
  statDate: string
  fetchedAt: number
  lists: Record<StatsSort, RankRow[]>
  /** championId -> 常见位置（如 ['top','middle','jungle']） */
  lanes: Record<number, string[]>
}

export interface ChampionStat {
  rank: number
  championId: number
  winRate: number
  pickRate: number
  banRate: number
  tier: string
  rankChange: number
  /** 相对上一份本地快照的胜率变化；没有历史时为 null */
  winRateDelta: number | null
  /** 近 7 日胜率（旧→新）；历史不足时是已有的那几天 */
  winRateHistory: number[]
}

export interface ChampionStatsResult {
  ok: boolean
  lane: StatsLane
  sort: StatsSort
  /** API 的 dtstatdate，形如 20261013 */
  statDate: string
  fetchedAt: number
  champions: ChampionStat[]
  /** championId -> 常见位置（来自 jade_hero_lane；lane=all 时用来显示位置列） */
  lanes: Record<number, string[]>
  /** 历史天数：UI 用它决定要不要显示涨跌 / 走势 */
  historyDays: number
  error?: string
}

/** 磁盘上的缓存 + 历史：{ caches: {lane: LanePayload}, history: {统计日: {lane: {championId: 胜率}}} } */
interface DiskStore {
  caches: Partial<Record<StatsLane, LanePayload>>
  history: Record<string, Partial<Record<StatsLane, Record<string, number>>>>
}

const memory = new Map<StatsLane, LanePayload>()
let store: DiskStore | null = null

function storePath(): string {
  return join(app.getPath('userData'), 'champion-stats.json')
}

async function loadStore(): Promise<DiskStore> {
  if (store) return store
  try {
    const raw = await readFile(storePath(), 'utf8')
    const parsed = JSON.parse(raw) as DiskStore
    store = { caches: parsed.caches ?? {}, history: parsed.history ?? {} }
  } catch {
    store = { caches: {}, history: {} }
  }
  return store
}

async function saveStore(): Promise<void> {
  if (!store) return
  try {
    const file = storePath()
    // userData 正常一定存在，这里只是防御：目录缺失时别把攒下来的历史悄悄丢掉
    await mkdir(dirname(file), { recursive: true })
    await writeFile(file, JSON.stringify(store), 'utf8')
  } catch {
    // 写不进去也不影响本次返回
  }
}

/** "1|60009|57.47|21.78|23.72|T1|0#2|..." -> RankRow[] */
function parseList(raw: string | undefined): RankRow[] {
  if (!raw) return []
  const rows: RankRow[] = []
  for (const item of raw.split('#')) {
    const parts = item.split('|')
    if (parts.length < 6) continue
    const heroId = Number(parts[1])
    if (!Number.isFinite(heroId)) continue
    rows.push({
      rank: Number(parts[0]),
      championId: heroId - HERO_ID_OFFSET,
      winRate: Number(parts[2]),
      pickRate: Number(parts[3]),
      banRate: Number(parts[4]),
      tier: parts[5] || '',
      rankChange: Number(parts[6] ?? 0)
    })
  }
  return rows
}

/** "60267_support#60266_top;middle;jungle#..." -> { championId: ['top','middle'] } */
function parseLanes(raw: string | undefined): Record<number, string[]> {
  const out: Record<number, string[]> = {}
  if (!raw) return out
  for (const item of raw.split('#')) {
    const [heroPart, lanePart] = item.split('_')
    const heroId = Number(heroPart)
    if (!Number.isFinite(heroId) || !lanePart) continue
    out[heroId - HERO_ID_OFFSET] = lanePart.split(';').filter(Boolean)
  }
  return out
}

const http = axios.create({
  baseURL: BASE,
  timeout: 12000,
  headers: {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36',
    Referer: 'https://101.qq.com/',
    Accept: 'application/json'
  }
})

async function fetchLane(lane: StatsLane): Promise<LanePayload> {
  const [rankRes, laneRes] = await Promise.all([
    http.get('/jade_hero_rank', { params: { lane, itier: 255 } }),
    http.get('/jade_hero_lane', { params: { lane: 'all', itype: 255 } }).catch(() => null)
  ])

  const payload = rankRes.data?.data
  // 参数不对时 API 会返回空模板 {"_fieldValues":{"R17960":""},"result":""}
  const result = payload?.result
  if (typeof result !== 'string' || !result) {
    throw new Error(payload?.message || '国服统计接口返回空数据')
  }
  const parsed = JSON.parse(result) as Record<string, string>
  const lists = {} as Record<StatsSort, RankRow[]>
  for (const sort of SORTS) {
    lists[sort] = parseList(parsed[LIST_KEY[sort]])
  }
  if (!lists.win.length) {
    throw new Error('国服统计接口返回的榜单为空')
  }
  const lanePayload = laneRes?.data?.data?.result
  const lanes = lanePayload
    ? parseLanes(
        (typeof lanePayload === 'string' ? JSON.parse(lanePayload) : lanePayload).hero_lane_list
      )
    : {}

  return {
    statDate: String(parsed.dtstatdate ?? ''),
    fetchedAt: Date.now(),
    lists,
    lanes
  }
}

/** 取该 lane 的数据：内存 → 磁盘（未过期）→ 网络 */
async function getLanePayload(lane: StatsLane, force = false): Promise<LanePayload> {
  const cachedMemory = memory.get(lane)
  if (!force && cachedMemory && Date.now() - cachedMemory.fetchedAt < CACHE_TTL_MS) {
    return cachedMemory
  }

  const disk = await loadStore()
  const cachedDisk = disk.caches[lane]
  if (!force && cachedDisk && Date.now() - cachedDisk.fetchedAt < CACHE_TTL_MS) {
    memory.set(lane, cachedDisk)
    return cachedDisk
  }

  try {
    const fresh = await fetchLane(lane)
    memory.set(lane, fresh)
    disk.caches[lane] = fresh
    await saveStore()
    return fresh
  } catch (error) {
    // 网络挂了就退到过期缓存，总比整页空白好
    if (cachedDisk) {
      memory.set(lane, cachedDisk)
      return cachedDisk
    }
    throw error
  }
}

/** 把当天的胜率写进本地历史（同一天重复调用是幂等的） */
async function recordHistory(lane: StatsLane, payload: LanePayload): Promise<void> {
  if (!payload.statDate) return
  const disk = await loadStore()
  const byDate = (disk.history[payload.statDate] ??= {})
  const snapshot: Record<string, number> = {}
  for (const row of payload.lists.win) {
    snapshot[String(row.championId)] = row.winRate
  }
  const before = JSON.stringify(byDate[lane] ?? {})
  byDate[lane] = snapshot
  if (JSON.stringify(snapshot) !== before) {
    const dates = Object.keys(disk.history).sort()
    for (const old of dates.slice(0, Math.max(0, dates.length - HISTORY_KEEP_DAYS))) {
      delete disk.history[old]
    }
    await saveStore()
  }
}

/** 该 lane 下所有有历史的日期（升序） */
async function historyDates(lane: StatsLane): Promise<string[]> {
  const disk = await loadStore()
  return Object.keys(disk.history)
    .filter((date) => disk.history[date]?.[lane])
    .sort()
}

export async function getChampionStats(
  options: { lane?: StatsLane; sort?: StatsSort; force?: boolean } = {}
): Promise<ChampionStatsResult> {
  const lane = options.lane ?? 'all'
  const sort = options.sort ?? 'win'
  try {
    const payload = await getLanePayload(lane, options.force)
    await recordHistory(lane, payload)

    const disk = await loadStore()
    const dates = await historyDates(lane)
    const currentIndex = dates.indexOf(payload.statDate)
    // 上一份快照：当前日期之前最近的一天（没有就是 null）
    const prevDate =
      currentIndex > 0 ? dates[currentIndex - 1] : currentIndex === -1 ? dates.at(-1) : null
    const prevSnapshot = prevDate ? disk.history[prevDate]?.[lane] : undefined
    const historyWindow = dates.slice(-HISTORY_DAYS)

    const rowList = payload.lists[sort] ?? payload.lists.win
    const champions: ChampionStat[] = rowList.map((row) => {
      const key = String(row.championId)
      const prev = prevSnapshot?.[key]
      return {
        ...row,
        winRateDelta: typeof prev === 'number' ? Math.round((row.winRate - prev) * 10) / 10 : null,
        winRateHistory: historyWindow
          .map((date) => disk.history[date]?.[lane]?.[key])
          .filter((value): value is number => typeof value === 'number')
      }
    })

    return {
      ok: true,
      lane,
      sort,
      statDate: payload.statDate,
      fetchedAt: payload.fetchedAt,
      champions,
      lanes: payload.lanes,
      historyDays: historyWindow.length
    }
  } catch (error) {
    return {
      ok: false,
      lane,
      sort,
      statDate: '',
      fetchedAt: Date.now(),
      champions: [],
      lanes: {},
      historyDays: 0,
      error: (error as Error).message
    }
  }
}

/* ------------------------------------------------------------------ 推荐出装 / 推荐符文 */

/**
 * 国服官方数据站的推荐出装与推荐符文（`lol_101strategy_build` / `lol_101strategy_runeinfo`）。
 *
 * 实测要点（2026-10-14，靠抓 101 站点自己的网络请求得到，不要凭猜）：
 * - `version_id` 要传**版本名**（如 `16.20`），不是 `database/versionlist` 里的数字 id（229）
 * - `lane` 要**大写**：`MIDDLE` / `TOP` / `JUNGLE` / `BOTTOM` / `SUPPORT` / `ALL`
 * - `itier` 是站点 UI 的段位档，实测 `26` = 翡翠+
 * - 数据在 `data.result`（JSON 字符串）；榜单类接口则在 `data._fieldValues.R<id>`，两处都要读
 */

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

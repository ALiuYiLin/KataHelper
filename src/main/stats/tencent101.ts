import { app } from 'electron'
import { mkdir, readFile, writeFile } from 'fs/promises'
import { dirname, join } from 'path'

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

import { BASE, CACHE_TTL_MS, HERO_ID_OFFSET, http } from './tencent101/http'

void BASE
/** 官方数据是按天统计的（dtstatdate 是 T-1），6 小时缓存完全够 */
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

/* ------------------------------------------- 推荐出装 / 推荐符文（拆到 strategy.ts） */

export {
  DEFAULT_ITIER,
  getChampionBuild,
  getChampionRunes,
  getChampionStrategy,
  type BuildPhase,
  type ChampionBuildResult,
  type ChampionRunesResult,
  type ChampionStrategyBundle,
  type RuneRecommendation
} from './tencent101/strategy'

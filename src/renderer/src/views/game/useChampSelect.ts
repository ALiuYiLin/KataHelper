import { computed, onMounted, ref, watch, type Ref } from 'vue'
import {
  acceptReadyCheck,
  getBulkTiers,
  getChampSelectGridChampions,
  getChampSelectSession,
  getChampionStrategy,
  getCurrentSummonerMatches,
  getLcuItems,
  getLobby,
  getLocalChampionMastery,
  getPerkInventory,
  getPerkPages,
  getReadyCheck,
  getRecommendedPerkPages,
  getSummonersByPuuids,
  importRunePage,
  updateRunePage,
  type ChampionBuild
} from '@renderer/api'
import { getChampionInfo, getGameVersion, getSummonerSpell } from '@renderer/api/ddragon'
import { getQueue } from '@renderer/constant/queues'
import { getItemIconUrl, getSpellIconUrl } from '@renderer/store'
import { useChampionStore } from '@renderer/store/champion'
import { useConfigStore } from '@renderer/store/config'
import { useGameStore } from '@renderer/store/game'
import { useSummonerStore } from '@renderer/store/summoner'
import type { Game, Matches, Participant, Spell } from '@renderer/types'
import type {
  BulkTier,
  ChampSelectPlayer,
  ChampSelectSession,
  LcuChampionSummary,
  LcuItem,
  LolChampionMastery,
  RecommendedPerkPage,
  SummonerProfile
} from '@renderer/types/lcu'
import { getChampionIconUrl } from '@renderer/utils'
import { groupNumber } from '@renderer/utils/format'
import { usePolling } from '@renderer/utils/polling'
import { rankLabel } from '@renderer/utils/rank'
import { sgpGetMatchHistorySummary } from '@renderer/api'
import type { SgpGameSummary } from '@renderer/types/sgp'
import { sgpGamesToLcu } from '@renderer/utils/sgp-game'
import { partyAssignment } from './mock'
import { summarizePlayer, type PlayerSummary } from './playerSummary'
import type {
  BuildView,
  ChampView,
  CompositionView,
  ImportState,
  MyPickView,
  PageStatus,
  PlayerView,
  PredictionView,
  RuneRowView,
  SpellView,
  TeamView
} from './types'

/** LCU 的字段全是可选的，统一走这里取数字，缺字段给 0 */
const num = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : 0

const str = (value: unknown): string => (typeof value === 'string' ? value : '')

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  if (typeof error === 'string') return error
  try {
    return JSON.stringify(error)
  } catch {
    return '未知错误'
  }
}

/** LCU 的 assignedPosition → 设计稿的中文分路（设计稿里中路写作「中路」） */
const POSITION_LABEL: Record<string, string> = {
  TOP: '上路',
  JUNGLE: '打野',
  MIDDLE: '中路',
  BOTTOM: '下路',
  UTILITY: '辅助'
}

/** timer.phase → 设计稿四个步骤的下标（禁用英雄 / 选用英雄 / 符文调整 / 进入对局） */
const PHASE_STEP: Record<string, number> = {
  PLANNING: 0,
  BAN_PICK: 1,
  FINALIZATION: 2
}

const ROMAN: Record<number, string> = { 1: 'I', 2: 'II', 3: 'III', 4: 'IV' }

/** 符文系的展示名（LCU /lol-perks/v1/styles 实测：8000 精密 / 8100 主宰 / 8200 巫术 / 8300 启迪 / 8400 坚决） */
const STYLE_LABEL: Record<number, string> = {
  8000: '精密',
  8100: '主宰',
  8200: '巫术',
  8300: '启迪',
  8400: '坚决'
}

/** 图标名取设计稿风格（AppIcon 的 Lucide 名），颜色沿用设计稿/令牌 */
const STYLE_ICON: Record<number, string> = {
  8000: 'flame',
  8100: 'droplet',
  8200: 'sparkles',
  8300: 'gem',
  8400: 'shield'
}

/**
 * 设计稿给「主系 · 精密」「副系 · 主宰」定了两个色值，tokens.css 里没有对应变量
 * （与 views/rank 的 TIER_COLOR 同样处理：集中在常量里，其余颜色一律走 token）。
 */
const STYLE_COLOR: Record<number, string> = {
  8000: '#c89b3c',
  8100: '#b34ae0',
  8200: 'var(--blade-strong)',
  8300: 'var(--blade-gold)',
  8400: 'var(--win)'
}

/** 推荐符文页的 perks 元素（types 里是 unknown[]，这里收窄成用得上的字段） */
interface PerkEntry {
  id?: number
  name?: string
  styleId?: number
}

interface ChampionEntry {
  key?: string
  name?: string
  title?: string
}

/**
 * 对局助手 · 选人阶段的真实数据。
 *
 * - 会话：`usePolling` 1s 轮询 `getChampSelectSession()`，404 = 当前不在选人（正常状态）
 * - 名字：`getSummonersByPuuids`（批量，POST 裸 JSON 数组，实测带 gameName）
 * - 段位：`getBulkTiers(summonerIds, ['RANKED_SOLO_5x5'])`
 * - 英雄名/熟练度：`getChampSelectGridChampions()`（实测 251 条，170 条带 masteryLevel）
 * - 最高评分：`getLocalChampionMastery()` 的 highestGrade
 * - 推荐符文：`getRecommendedPerkPages(championId, position, 11)`（实测 3 套）
 * - 导入符文：`importRunePage()`（用户点按钮才执行）
 * - 自动接受：开关打开后 1s 轮询 `getReadyCheck()`，InProgress 时 `acceptReadyCheck()`
 * - 推荐出装：`getCurrentSummonerMatches` 近 20 局里该英雄的 item0..item5 统计 + `getLcuItems()` 金币
 */
export interface ChampSelectState {
  /** DEV 预览：注入/清除一个「假的选人会话」（只在 KATA_DEV_PREVIEW=1 时被调用） */
  useSessionPreview: (injected: ChampSelectSession | null) => Promise<void>
  status: Ref<PageStatus>
  phaseChip: Ref<string>
  timerText: Ref<string>
  activeStep: Ref<number>
  /** 队列名（会话 queueId → 静态队列表） */
  queueLabel: Ref<string>
  /** 副标题：大区 + 开黑情况（都是真数据） */
  queueSub: Ref<string>
  blueTeam: Ref<TeamView>
  redTeam: Ref<TeamView>
  banTotal: Ref<number>
  /** 阵容分析（按 DDragon 定位统计，见 CompositionView 注释） */
  composition: Ref<CompositionView>
  /** 段位对比（不是胜率预测） */
  prediction: Ref<PredictionView>
  myPick: Ref<MyPickView>
  myChampionId: Ref<number>
  runeRows: Ref<RuneRowView[]>
  runeError: Ref<string>
  build: Ref<BuildView | null>
  buildPriceText: Ref<string>
  /** 出装卡副标题：国服官方推荐 + 版本/日期 + 选取率/胜率（拿不到官方数据时为空） */
  buildNote: Ref<string>
  buildIcons: Ref<Record<number, string>>
  importState: Ref<ImportState>
  canImport: Ref<boolean>
  importRunes: () => Promise<void>
  autoAccept: Ref<boolean>
  autoAcceptMessage: Ref<string>
  autoAcceptFailed: Ref<boolean>
}

export function useChampSelect(): ChampSelectState {
  const summoner = useSummonerStore()
  const gameStore = useGameStore()
  const championStore = useChampionStore()
  const configStore = useConfigStore()

  const status = ref<PageStatus>('loading')
  const session = ref<ChampSelectSession | null>(null)

  const profiles = ref<Record<string, SummonerProfile>>({})
  const tierText = ref<Record<number, string>>({})
  /** summonerId → 大段 key（PLATINUM…）。段位对比要用，中文文案反查太脏，所以另存一份 */
  const tierKeys = ref<Record<number, string>>({})
  /** 灵活组排段位文案（设计稿玩家卡的第二行段位） */
  const flexText = ref<Record<number, string>>({})
  /** puuid → 近期表现汇总（玩家卡的胜率/KDA/Akari/英雄池/近 5 局） */
  const summaries = ref<Record<string, PlayerSummary>>({})
  /** 已经拉过近期战绩的 puuid（含失败的，避免 1 秒轮询里反复打 SGP） */
  const summaryRequested = new Set<string>()
  const grid = ref<Record<number, LcuChampionSummary>>({})
  const masteries = ref<Record<number, LolChampionMastery>>({})
  const items = ref<Record<number, LcuItem>>({})

  const recommended = ref<RecommendedPerkPage[]>([])
  const runeError = ref('')
  const build = ref<BuildView | null>(null)
  const importState = ref<ImportState>({ status: 'idle', message: '' })

  const autoAccept = ref(false)
  const autoAcceptMessage = ref('')
  const autoAcceptFailed = ref(false)

  /* ------------------------------------------------------------------ 基础取数 */

  /** DDragon 数据没走过 /connect 时补一次：没有 gameStore.version 连英雄图标都拼不出来 */
  async function ensureDdragon(): Promise<void> {
    try {
      if (!gameStore.version) {
        const versions = await getGameVersion<string[]>()
        gameStore.version = versions?.[0] ?? ''
      }
      if (!Object.keys(championStore.champions ?? {}).length) {
        const info = await getChampionInfo<{ data: Record<string, ChampionEntry> }>()
        championStore.champions = info?.data ?? {}
      }
      if (!gameStore.summoner?.data) {
        gameStore.summoner = await getSummonerSpell()
      }
    } catch {
      // 未连接客户端 / 无网络：英雄名走 LCU 网格，图标留空由 Avatar 首字兜底
    }
  }

  /** 选人网格 + 我的熟练度 + 全部装备（都是一次性只读数据，进页面拉一次） */
  async function loadStatic(): Promise<void> {
    const [gridResult, masteryResult, itemResult] = await Promise.allSettled([
      getChampSelectGridChampions(),
      getLocalChampionMastery(),
      getLcuItems()
    ])

    if (gridResult.status === 'fulfilled' && gridResult.value.ok && gridResult.value.data) {
      const map: Record<number, LcuChampionSummary> = {}
      for (const champion of gridResult.value.data) map[champion.id] = champion
      grid.value = map
    }

    if (masteryResult.status === 'fulfilled' && Array.isArray(masteryResult.value)) {
      const map: Record<number, LolChampionMastery> = {}
      for (const entry of masteryResult.value) map[entry.championId] = entry
      masteries.value = map
    }

    if (itemResult.status === 'fulfilled' && Array.isArray(itemResult.value)) {
      const map: Record<number, LcuItem> = {}
      for (const item of itemResult.value) map[item.id] = item
      items.value = map
    }
  }

  /* ------------------------------------------------------------------ 开黑分组 */

  /**
   * 和我一起排队的人（真实开黑分组）。
   *
   * 选人会话里**没有任何 party 字段** —— 官方 schema
   * `TeamBuilderDirect-ChampSelectPlayerSelection` 只有 cellId / championId / championPickIntent /
   * assignedPosition / puuid / summonerId / spell*Id 这些，没有组队信息。唯一的真实线索是大厅
   * `GET /lol-lobby/v2/lobby` 的 `members`：排队前大厅里那几位就是你的开黑队友。
   *
   * 进选人阶段后大厅会变成整队 5 人（也可能直接 404），所以只在 **2 ≤ 人数 < 5** 时记录：
   * 人数等于 5 时无法区分「五排」和「五个路人」，这种时候宁可不打标，也不编一个分组出来。
   */
  const premadePuuids = ref<Set<string>>(new Set())

  async function captureLobby(): Promise<void> {
    try {
      const response = await getLobby()
      const members = response?.data?.members ?? []
      if (members.length >= 2 && members.length < 5) {
        premadePuuids.value = new Set(
          members.map((member) => str(member.puuid)).filter((puuid) => puuid.length > 0)
        )
      }
    } catch {
      // 不在大厅（404）是正常状态：拿不到开黑信息就不打标
    }
  }

  /* ------------------------------------------------------------------ 展示映射 */

  function ddragonEntry(id: number): ChampionEntry | undefined {
    const all = Object.values(championStore.champions ?? {}) as ChampionEntry[]
    return all.find((item) => String(item.key) === String(id))
  }

  /** 英雄 id → 展示项；英雄名优先用 LCU 网格（中文，实测 251 条），图标用 DDragon */
  function champView(id: number): ChampView | undefined {
    if (!id || id <= 0) return undefined
    const name = str(grid.value[id]?.name) || str(ddragonEntry(id)?.name) || `英雄 ${id}`
    return { id, name, initial: name.slice(0, 1), icon: getChampionIconUrl(id) || undefined }
  }

  function profileIconUrl(iconId?: number): string | undefined {
    if (!iconId || !gameStore.version) return undefined
    return `https://ddragon.leagueoflegends.com/cdn/${gameStore.version}/img/profileicon/${iconId}.png`
  }

  function banViews(ids?: number[]): ChampView[] {
    return (ids ?? [])
      .filter((id) => num(id) > 0)
      .map((id) => champView(id))
      .filter((view): view is ChampView => Boolean(view))
  }

  /**
   * 从「已完成的 ban 动作」里取禁选英雄。
   *
   * 实测（自定义对局）：禁选动作在 `session.actions` 里是 `{type:'ban', completed:true, championId:67}`，
   * 但同一时刻 `session.bans.myTeamBans` 仍然是**空数组**、`numBans = 0`。
   * 所以只依赖 `bans` 的话这一局什么都显示不出来，这里用动作兜底（只认 completed，避免把 hover 当成已禁）。
   */
  function banIdsFromActions(mine: boolean): number[] {
    const myCells = new Set(myTeam.value.map((player) => num(player.cellId)))
    const ids: number[] = []
    for (const action of (session.value?.actions ?? []).flat()) {
      if (str(action?.type) !== 'ban' || !action?.completed) continue
      const championId = num(action.championId)
      if (championId <= 0) continue
      if (myCells.has(num(action.actorCellId)) === mine) ids.push(championId)
    }
    return ids
  }

  /** 我方 / 敌方的禁选列表：优先 session.bans，为空时回落到禁选动作 */
  function banIdsOf(mine: boolean): number[] {
    const bans = session.value?.bans
    const declared = mine ? bans?.myTeamBans : bans?.theirTeamBans
    if (declared?.length) return declared
    return banIdsFromActions(mine)
  }

  const playersOf = (current: ChampSelectSession): ChampSelectPlayer[] => [
    ...(current.myTeam ?? []),
    ...(current.theirTeam ?? [])
  ]

  const myCellId = computed(() => {
    const cellId = session.value?.localPlayerCellId
    return typeof cellId === 'number' ? cellId : -1
  })

  const myTeam = computed<ChampSelectPlayer[]>(() => session.value?.myTeam ?? [])
  const theirTeam = computed<ChampSelectPlayer[]>(() => session.value?.theirTeam ?? [])

  const localPlayer = computed<ChampSelectPlayer | undefined>(
    () =>
      myTeam.value.find(
        (player) => typeof player.cellId === 'number' && player.cellId === myCellId.value
      ) ?? myTeam.value[0]
  )

  /**
   * actions 是二维数组（每一轮一个数组），这里展平后按 pickTurn 给同一队的玩家排 1..5，
   * 对应设计稿 PickSlot 右下角的小圆圈。没有 pick 动作（如大乱斗）时回落到数组顺序；
   * cellId 缺失（字段可选）的玩家排在最后，不会和 cellId=0 的人撞在一起。
   */
  function orderForTeam(team: ChampSelectPlayer[]): number[] {
    const turns = new Map<number, number>()
    for (const action of (session.value?.actions ?? []).flat()) {
      if (str(action?.type) !== 'pick') continue
      const actorCellId = action?.actorCellId
      const turn = num(action?.pickTurn)
      // cellId 0 是合法格子号，不能用 !cellId 过滤
      if (typeof actorCellId !== 'number' || turn <= 0) continue
      const previous = turns.get(actorCellId)
      if (previous === undefined || turn < previous) turns.set(actorCellId, turn)
    }
    const turnOf = (index: number): number => {
      const cellId = team[index]?.cellId
      if (typeof cellId !== 'number') return 999
      return turns.get(cellId) ?? 999
    }
    const order: number[] = []
    team
      .map((_, index) => index)
      .sort((a, b) => turnOf(a) - turnOf(b) || a - b)
      .forEach((teamIndex, position) => {
        order[teamIndex] = position + 1
      })
    return order
  }

  function playerRows(team: ChampSelectPlayer[], side: 'blue' | 'red'): PlayerView[] {
    const order = orderForTeam(team)

    /**
     * 开黑标记：只标「和我一起排队的人」（来自大厅 members，见 captureLobby）。
     * 会话里没有 party 字段，敌人那侧更拿不到，所以认不出来就不标 —— 不再用设计稿的假编组。
     */
    const rows = team.map((player) => {
      const puuid = str(player.puuid)
      const profile = puuid ? profiles.value[puuid] : undefined
      const hasCellId = typeof player.cellId === 'number'
      const cellId = num(player.cellId)
      // cellId 缺失的玩家不能当成自己（cellId=0 是合法格子号）
      const isMe = hasCellId && cellId === myCellId.value
      // 会话自带 gameName（schema 确认），优先用它，批量解析只作为兜底
      /*
       * 电脑玩家：实测自定义对局里电脑的 `summonerId` = 0、`gameName` 为空（`isHumanoid` = true），
       * 没有任何可显示的名字 —— 标成「电脑」比「未知玩家」准确（真实玩家只在解析失败时才叫未知玩家）。
       */
      const isBot = num(player.summonerId) === 0 && !str(player.gameName)
      const name =
        str(player.gameName) ||
        str(profile?.gameName) ||
        (isMe ? summoner.gameName : '') ||
        (isBot ? '电脑' : '未知玩家')
      return { player, profile, cellId, isMe, name, puuid }
    })

    return rows.map(({ player, profile, cellId, isMe, name, puuid }, index) => {
      const summonerId = num(profile?.summonerId) || num(player.summonerId)
      const pickId = num(player.championId) || num(player.championPickIntent)
      const position = str(player.assignedPosition).toUpperCase()
      const realtimeRank = tierText.value[summonerId]
      return {
        key: `${side}-${index}-${cellId}`,
        cellId,
        name,
        me: isMe,
        // 自己的段位优先用 summoner store（未定级时仍然用批量段位的真实结果）
        rank: (isMe && summoner.solo ? summoner.soloLabel : '') || realtimeRank || '未定级',
        // 灵活组排段位（设计稿玩家卡第二行；批量段位没给就是「未定级」）
        flexRank: flexText.value[summonerId] ?? '',
        // 近期表现（胜率/KDA/Akari/英雄池/近 5 局）：来自这个人最近 20 局的 SGP 汇总
        summary: puuid ? summaries.value[puuid] : undefined,
        // 胜率只有自己能算（summoner store 的单双排数据）
        winRate: isMe && summoner.solo ? `胜率 ${summoner.soloWinRate}%` : undefined,
        order: order[index] ?? index + 1,
        position: POSITION_LABEL[position] ?? '',
        pick: champView(pickId),
        championLocked: num(player.championId) > 0,
        profileIcon: profileIconUrl(num(profile?.profileIconId)),
        party: premadePuuids.value.has(puuid) ? partyAssignment(1) : undefined,
        // 设计稿按开黑分组给卡片描边上色（小队 A 青 / B 蓝 / C 绿 / 无组用默认边框）
        strokeColor: premadePuuids.value.has(puuid) ? partyAssignment(1).solid : undefined
      } satisfies PlayerView
    })
  }

  /**
   * 队伍级汇总（设计稿 Head 右侧：队均胜率 / 队均 KDA / 标签）。
   * 只统计「有近期数据」的成员，避免没数据的人把平均值稀释成假的 0。
   */
  function teamSummary(players: PlayerView[]): Pick<TeamView, 'avgWinRate' | 'avgKda' | 'tags'> {
    const withData = players.filter((player) => player.summary && player.summary.games > 0)
    if (!withData.length) return { avgWinRate: '—', avgKda: '—', tags: [] }

    const winRate = Math.round(
      withData.reduce((sum, player) => sum + (player.summary?.winRate ?? 0), 0) / withData.length
    )
    const kda =
      withData.reduce((sum, player) => sum + (player.summary?.kda ?? 0), 0) / withData.length

    /*
     * 设计稿 Head 的两个徽标：
     * 1) 开黑人数（「2 黑」）—— 用分组实底色
     * 2) 队伍成色（胜率队绿 / 败率队红 / 均势队中性）
     * 徽标是**实底色块 + 深色字**，所以这里只给颜色，文字色由组件统一。
     */
    /*
     * 阈值照 Akari（设计稿 TAGS·Section 三 也写了同一套）：
     * - `{n} 黑`：预组队人数 ≥ 2
     * - 胜率队：预组队人数 ≥ 3、每人 ≥ 13 场、胜率 ≥ 90%
     * - 败率队：预组队人数 ≥ 2、胜率 ≤ 25%
     * 都不满足就不出徽标（不再有我自己造的「均势队」）。
     */
    const partyMembers = players.filter((player) => player.party)
    const partySize = partyMembers.length
    const partyWithData = partyMembers.filter((player) => (player.summary?.games ?? 0) > 0)
    const partyWinRate = partyWithData.length
      ? Math.round(
          partyWithData.reduce((sum, player) => sum + (player.summary?.winRate ?? 0), 0) /
            partyWithData.length
        )
      : 0
    const partySamplesEnough =
      partyWithData.length >= 3 &&
      partyWithData.every((player) => (player.summary?.games ?? 0) >= 13)

    const tags: { text: string; color: string; soft?: boolean }[] = []
    if (partySize >= 2) tags.push({ text: `${partySize} 黑`, color: '#e8a93c' })
    if (partySamplesEnough && partyWinRate >= 90) tags.push({ text: '胜率队', color: '#35c08a' })
    else if (partyMembers.length >= 2 && partyWinRate > 0 && partyWinRate <= 25) {
      tags.push({ text: '败率队', color: '#e05568' })
    }

    return { avgWinRate: `${winRate}%`, avgKda: kda.toFixed(2), tags }
  }

  const blueTeam = computed<TeamView>(() => {
    const players = playerRows(myTeam.value, 'blue')
    const bans = banViews(banIdsOf(true))
    return {
      side: 'blue',
      name: '蓝色方',
      badge: '己方',
      players,
      bans,
      ...teamSummary(players),
      bansText: `已禁用 ${bans.length} / ${banTotal.value}`
    }
  })

  const redTeam = computed<TeamView>(() => {
    const players = playerRows(theirTeam.value, 'red')
    const bans = banViews(banIdsOf(false))
    return {
      side: 'red',
      name: '红色方',
      badge: '敌方',
      players,
      bans,
      ...teamSummary(players),
      bansText: `已禁用 ${bans.length} / ${banTotal.value}`
    }
  })

  /** 设计稿「已禁用 5 / 10」的分母：优先 session.bans.numBans，拿不到用双方实际禁选数 */
  const banTotal = computed(() => {
    const declared = num(session.value?.bans?.numBans)
    if (declared > 0) return declared
    return blueTeam.value.bans.length + redTeam.value.bans.length
  })

  /* ------------------------------------------------------------------ 队列 / 双方对比 */

  /** 队列名：会话自带 queueId（官方 schema 确认有这个字段），静态队列表查中文描述 */
  const queueLabel = computed(() => {
    const current = session.value
    const queue = getQueue(num(current?.queueId))
    if (queue?.description || queue?.tag) return queue.description || queue.tag || ''
    // 3100 = 国服自定义对局（本仓库队列表里没有），用会话自带的 isCustomGame 兜底
    return current?.isCustomGame ? '自定义对局' : '未知模式'
  })

  /** 副标题：大区（/lol-chat/v1/me，已在 summoner store 统一解析）+ 开黑情况（大厅 members） */
  const queueSub = computed(() => {
    const platform = configStore.platformName.value || '未知大区'
    const size = premadePuuids.value.size
    return `${platform} · ${size >= 2 ? `与 ${size - 1} 位好友组队` : '单排'}`
  })

  const TIER_SCORE: Record<string, number> = {
    IRON: 1,
    BRONZE: 2,
    SILVER: 3,
    GOLD: 4,
    PLATINUM: 5,
    EMERALD: 6,
    DIAMOND: 7,
    MASTER: 8,
    GRANDMASTER: 9,
    CHALLENGER: 10
  }

  const TIER_NAME: Record<number, string> = {
    1: '黑铁',
    2: '青铜',
    3: '白银',
    4: '黄金',
    5: '铂金',
    6: '翡翠',
    7: '钻石',
    8: '大师',
    9: '宗师',
    10: '王者'
  }

  function scoreOf(player: ChampSelectPlayer): number {
    const summonerId = num(player.summonerId) || num(profiles.value[str(player.puuid)]?.summonerId)
    return TIER_SCORE[str(tierKeys.value[summonerId]).toUpperCase()] ?? 0
  }

  /** 一方已定级玩家的平均段位分；一个都没定级时 null */
  function averageScore(team: ChampSelectPlayer[]): number | null {
    const scores = team.map(scoreOf).filter((score) => score > 0)
    if (!scores.length) return null
    return scores.reduce((sum, value) => sum + value, 0) / scores.length
  }

  function scoreLabel(score: number | null): string {
    if (score === null) return '未知'
    return TIER_NAME[Math.min(10, Math.max(1, Math.round(score)))] ?? '未知'
  }

  /** DDragon 的英雄定位/属性 —— 阵容对比唯一的真实原料 */
  function champMeta(championId: number): { tags: string[]; attack: number; magic: number } {
    const entry = ddragonEntry(championId) as
      (ChampionEntry & { tags?: string[]; info?: { attack?: number; magic?: number } }) | undefined
    return {
      tags: entry?.tags ?? [],
      attack: num(entry?.info?.attack),
      magic: num(entry?.info?.magic)
    }
  }

  /**
   * 阵容分析：LCU / DDragon 都没有「伤害构成」「团战能力」这类数据，
   * 所以换成能从真实选人算出来的量：按 DDragon 的英雄定位统计我方的
   * 物理/魔法倾向与职能人数。百分比 = 人数占比，不再编 42 / 38 / 20。
   */
  const composition = computed<CompositionView>(() => {
    const ids = myTeam.value
      .map((player) => num(player.championId) || num(player.championPickIntent))
      .filter((id) => id > 0)
    const metas = ids.map(champMeta)
    const total = metas.length || 1
    // 条宽按「占满 5 人」等比缩放，各行之间可以直接比长短
    const bar = (count: number): number => Math.max(4, Math.round((count / 5) * 130))
    const tagCount = (tag: string): number => metas.filter((meta) => meta.tags.includes(tag)).length
    const physical = metas.filter((meta) => meta.attack >= meta.magic).length
    const magic = metas.length - physical
    return {
      sub: ids.length ? `按英雄定位统计 · 已选 ${ids.length}/5` : '等待双方选人',
      damage: [
        {
          pct: `${Math.round((physical / total) * 100)}%`,
          label: '物理倾向',
          width: bar(physical),
          color: 'var(--loss)'
        },
        {
          pct: `${Math.round((magic / total) * 100)}%`,
          label: '魔法倾向',
          width: bar(magic),
          color: 'var(--blade-strong)'
        },
        {
          pct: `${ids.length}/5`,
          label: '已选英雄',
          width: bar(ids.length),
          color: 'var(--blade-gold)'
        }
      ],
      metrics: [
        { label: '坦克', value: `${tagCount('Tank')} 人`, tone: 'win' },
        { label: '战士', value: `${tagCount('Fighter')} 人`, tone: 'blade' },
        { label: '刺客', value: `${tagCount('Assassin')} 人`, tone: 'gold' },
        { label: '辅助', value: `${tagCount('Support')} 人`, tone: 'win' }
      ]
    }
  })

  /**
   * 段位对比（原设计稿的「对局预测」）。
   * LCU 没有胜负预测接口，也没有胜率模型，所以这里**不编胜率**：
   * 只把双方真实平均段位做对比，并在副标题里写清楚这是段位对比而不是胜率。
   */
  const prediction = computed<PredictionView>(() => {
    const blueScore = averageScore(myTeam.value)
    const redScore = averageScore(theirTeam.value)
    const comparable = blueScore !== null && redScore !== null
    const total = (blueScore ?? 0) + (redScore ?? 0) || 1
    // 只有一方有段位时不做对比，否则会渲染成 100% / 0%，看起来像压倒性优势，其实只是没数据
    const blue = comparable ? Math.round(((blueScore ?? 0) / total) * 100) : 50
    return {
      sub: comparable ? '双方平均段位对比（不是胜率）' : '段位不足，暂不对比',
      blue,
      red: 100 - blue,
      left: `蓝色方 平均 ${scoreLabel(blueScore)}`,
      right: `红色方 平均 ${scoreLabel(redScore)}`
    }
  })

  /**
   * 倒计时。LCU 的 adjustedTimeLeftInPhase / totalTimeInPhase 单位是毫秒，
   * 这里用「一个完整阶段的时长不可能只有几百」来判定单位，万一返回秒也能正确显示。
   */
  const timerSeconds = computed<number | undefined>(() => {
    const timer = session.value?.timer
    const raw = timer?.adjustedTimeLeftInPhase
    if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0) return undefined
    const total = timer?.totalTimeInPhase
    const inMilliseconds = typeof total === 'number' && total > 0 ? total > 300 : raw > 300
    return Math.max(0, Math.ceil(inMilliseconds ? raw / 1000 : raw))
  })

  const timerText = computed(() =>
    timerSeconds.value === undefined ? '--' : `${timerSeconds.value}`
  )

  const phaseChip = computed(() => {
    if (status.value === 'loading') return '正在读取选人会话…'
    if (status.value === 'offline') return '未连接客户端'
    if (status.value !== 'active') return '当前不在选人阶段'
    return timerSeconds.value === undefined
      ? '选人阶段进行中'
      : `选人阶段进行中 · 剩余 ${timerSeconds.value} 秒`
  })

  const activeStep = computed(() => {
    const phase = str(session.value?.timer?.phase).toUpperCase()
    return PHASE_STEP[phase] ?? 1
  })

  /* ------------------------------------------------------------------ 我的选择 */

  /** 我的英雄：已锁定 > 本轮 hover 的动作 > 预选 */
  const myChampionId = computed(() => {
    const player = localPlayer.value
    const locked = num(player?.championId)
    if (locked > 0) return locked
    const hovered = (session.value?.actions ?? [])
      .flat()
      .find(
        (action) =>
          str(action?.type) === 'pick' &&
          num(action?.actorCellId) === myCellId.value &&
          num(action?.championId) > 0
      )
    if (hovered) return num(hovered.championId)
    return num(player?.championPickIntent)
  })

  const myPosition = computed(() => str(localPlayer.value?.assignedPosition).toUpperCase())

  const positionLabel = computed(() => POSITION_LABEL[myPosition.value] || '待分配')

  const masteryText = computed(() => {
    const entry = grid.value[myChampionId.value]
    const local = masteries.value[myChampionId.value]
    /*
     * 熟练度优先用选人网格（它带 masteryLevel/masteryPoints），但**网格接口只在选人期间可用** ——
     * 页面在进选人之前挂载时它是空的，所以回落到 `/lol-champion-mastery/v1/local-player/champion-mastery`
     * （这个接口任何时候都能用，实测 Syndra 5 级 / 26147 点）。
     */
    const level = num(entry?.masteryLevel) || num(local?.championLevel)
    const points = num(entry?.masteryPoints) || num(local?.championPoints)
    if (!level && !points) return '暂无该英雄熟练度'
    const parts = [`熟练度 ${level} 级`, `${groupNumber(points)} 点`]
    const grade = str(local?.highestGrade)
    if (grade) parts.push(`最高评分 ${grade}`)
    return parts.join(' · ')
  })

  /** DDragon 的召唤师技能数据（gameStore.summoner）取名字/图标，拿不到就留给设计稿占位图标 */
  function spellEntry(id: number): Spell | undefined {
    const data = gameStore.summoner?.data
    if (!id || !data) return undefined
    return Object.values(data).find((spell) => spell.key === String(id))
  }

  const mySpells = computed<SpellView[]>(() =>
    [num(localPlayer.value?.spell1Id), num(localPlayer.value?.spell2Id)].map((id, index) => {
      const spell = spellEntry(id)
      return {
        id,
        name: spell?.name ?? '',
        icon: spell ? getSpellIconUrl(id) || undefined : undefined,
        fallback: index === 0 ? 'zap' : 'flame'
      }
    })
  )

  /**
   * 会话里还有 myTeam[].selectedSkinId / wardSkinId，但设计稿的 Showcase 只有一张英雄方图：
   * 皮肤原画在 LCU 端口上（index.html 的 CSP 只放行 DDragon），要按皮肤展示得再拉
   * `/cdn/{version}/data/zh_CN/champion/{alias}.json` 做 skinId → 原画映射，这一版先不用。
   */
  const myPick = computed<MyPickView>(() => {
    const champion = champView(myChampionId.value)
    const title = str(ddragonEntry(myChampionId.value)?.title)
    return {
      role: positionLabel.value,
      champion,
      subtitle: [title, positionLabel.value].filter(Boolean).join(' · '),
      mastery: masteryText.value,
      spells: mySpells.value
    }
  })

  /* --------------------------------------------------- 推荐出装 / 推荐符文（国服官方 101） */

  /**
   * 国服官方数据站（101.qq.com）的**推荐出装**。
   *
   * 与「我自己近 20 局的常用出装」是两回事：这个才是推荐，带选取率/胜率，
   * 来自站点按「英雄 + 分路 + 段位档（26 = 翡翠+）」统计的官方数据。
   * 拿不到时才退回本地聚合，所以两种来源不会互相覆盖（见 loadBuild 的守卫）。
   */
  const strategyBuild = ref<ChampionBuild | null>(null)

  /** 选人会话的分路 → 101 的分路大写值（101 里 UTILITY 叫 SUPPORT） */
  function strategyLane(): string {
    const position = myPosition.value
    if (!position) return 'MIDDLE'
    return position === 'UTILITY' ? 'SUPPORT' : position
  }

  /** 官方推荐 → 设计稿的 6 个格子：核心三件 + 第 4/5/6 件 */
  function buildViewFromStrategy(result: ChampionBuild): BuildView | null {
    const ids = [
      ...(result.core[0]?.ids ?? []),
      ...(result.fourth[0]?.ids.slice(0, 1) ?? []),
      ...(result.fifth[0]?.ids.slice(0, 1) ?? []),
      ...(result.sixth[0]?.ids.slice(0, 1) ?? [])
    ].slice(0, 6)
    if (!ids.length) return null
    return {
      // 名字/总价都来自 LCU 的 items.json（本地就有，不用再打接口）
      items: ids.map((id) => ({ id, name: str(items.value[id]?.name) || `装备 ${id}` })),
      price: ids.reduce((total, id) => total + num(items.value[id]?.priceTotal), 0),
      sample: 0
    }
  }

  async function loadStrategy(championId: number): Promise<void> {
    if (!championId) {
      strategyBuild.value = null
      return
    }
    try {
      const bundle = await getChampionStrategy({ championId, lane: strategyLane() })
      // 英雄可能在请求途中被换掉
      if (myChampionId.value !== championId) return
      strategyBuild.value = bundle.build
      const view = bundle.build.ok ? buildViewFromStrategy(bundle.build) : null
      if (view) build.value = view
    } catch {
      // 拿不到官方推荐 → 保留「我自己近 20 局的常用出装」
    }
  }

  /** 出装卡副标题：来源 + 版本/日期 + 核心选取率/胜率 + 初始装名字 */
  const buildNote = computed(() => {
    const result = strategyBuild.value
    if (!result?.ok) return ''
    const date = result.statDate
    const parts = [
      '国服官方推荐',
      `${result.version}${date.length === 8 ? ` · ${date.slice(4, 6)}-${date.slice(6, 8)}` : ''}`
    ]
    const core = result.core[0]
    if (core) parts.push(`核心选取 ${core.pickRate}% / 胜率 ${core.winRate}%`)
    const starting = result.starting?.ids ?? []
    if (starting.length) {
      parts.push(`初始 ${starting.map((id) => str(items.value[id]?.name) || id).join(' + ')}`)
    }
    return parts.join(' · ')
  })

  /* ------------------------------------------------------------------ 推荐符文 */

  function perkEntries(page: RecommendedPerkPage): PerkEntry[] {
    const raw = page.perks
    if (!Array.isArray(raw)) return []
    return raw
      .filter((perk): perk is PerkEntry => typeof perk === 'object' && perk !== null)
      .map((perk) => perk as PerkEntry)
  }

  /** 实测字段名是 secondaryPerkStyleId（types 里只声明了 subPerkStyleId，走索引签名取） */
  function secondaryStyleId(page: RecommendedPerkPage): number {
    return num(page.secondaryPerkStyleId)
  }

  function keystoneOf(page: RecommendedPerkPage, perks: PerkEntry[]): PerkEntry {
    const raw = page.keystone
    if (raw && typeof raw === 'object') return raw as PerkEntry
    return perks[0] ?? {}
  }

  const recommendedPage = computed<RecommendedPerkPage | undefined>(() => recommended.value[0])

  const runeRows = computed<RuneRowView[]>(() => {
    const page = recommendedPage.value
    if (!page) return []
    const primaryId = num(page.primaryPerkStyleId)
    const secondaryId = secondaryStyleId(page)
    const perks = perkEntries(page)
    const keystone = keystoneOf(page, perks)
    const rows: RuneRowView[] = [
      {
        tree: `主系 · ${STYLE_LABEL[primaryId] ?? '未知'}`,
        keystone: str(keystone.name) || '未知符文',
        icon: STYLE_ICON[primaryId] ?? 'sparkles',
        color: STYLE_COLOR[primaryId] ?? 'var(--blade-strong)'
      }
    ]
    if (secondaryId) {
      const secondaryRune = perks.find(
        (perk) => num(perk.styleId) === secondaryId && num(perk.id) !== num(keystone.id)
      )
      rows.push({
        tree: `副系 · ${STYLE_LABEL[secondaryId] ?? '未知'}`,
        keystone: str(secondaryRune?.name) || '未知符文',
        icon: STYLE_ICON[secondaryId] ?? 'sparkles',
        color: STYLE_COLOR[secondaryId] ?? 'var(--blade-strong)'
      })
    }
    return rows
  })

  async function loadRunes(championId: number): Promise<void> {
    // LCU 的 position 必须是 MIDDLE/TOP/JUNGLE/BOTTOM/UTILITY，传空会 400；
    // 没有分路（大乱斗/无位置队列）时按中路兜底，实测 112 中路能返回 3 套
    const position = myPosition.value || 'MIDDLE'
    try {
      const pages = await getRecommendedPerkPages(championId, position, 11)
      recommended.value = Array.isArray(pages) ? pages : []
      runeError.value = ''
    } catch (error) {
      recommended.value = []
      runeError.value = `推荐符文读取失败：${errorMessage(error)}`
    }
  }

  const canImport = computed(
    () =>
      Boolean(recommendedPage.value) &&
      myChampionId.value > 0 &&
      importState.value.status !== 'loading'
  )

  /**
   * 导入符文页。
   *
   * ⚠️ 坑：国服账号的**自定义符文页有上限**（实测这个号 `customPageCount=2`、`canAddCustomPage=false`），
   * 直接 POST 会返回 400 `Max pages reached`。所以顺序是：
   * 1. 先找我们自己以前建的页（名字以「卡特助手」开头）→ **PUT 覆盖更新**（不占新页，实测 201）；
   * 2. 没有我们的页、且还能新建 → POST 新建；
   * 3. 页数满了又没有可复用的页 → 明确说清「去客户端删一页」，而不是把 400 原样抛给用户。
   *
   * 为什么不直接删页腾位置：那会动用户自己手写的符文页，代价太大（他账号里就有一页是别处导入的）。
   */
  async function importRunes(): Promise<void> {
    const page = recommendedPage.value
    const champion = champView(myChampionId.value)
    const primaryStyleId = num(page?.primaryPerkStyleId)
    const subStyleId = page ? secondaryStyleId(page) : 0
    const selectedPerkIds = (page ? perkEntries(page) : [])
      .map((perk) => num(perk.id))
      .filter((id) => id > 0)

    if (!page || !primaryStyleId || !subStyleId || !selectedPerkIds.length) {
      importState.value = {
        status: 'error',
        message: runeError.value || '暂无可用推荐符文，无法导入'
      }
      return
    }

    const name = `卡特助手 · ${champion?.name ?? '英雄'}`
    const body = { name, primaryStyleId, subStyleId, selectedPerkIds }
    importState.value = { status: 'loading', message: '正在导入符文页…' }
    try {
      const pages = (await getPerkPages().catch(() => [])) as { id?: number; name?: string }[]
      const mine = (Array.isArray(pages) ? pages : []).find((item) =>
        str(item?.name).startsWith('卡特助手')
      )
      if (mine && num(mine.id) > 0) {
        await updateRunePage(num(mine.id), body)
        importState.value = { status: 'done', message: `已更新符文页「${name}」` }
        return
      }

      const inventory = await getPerkInventory().catch(() => null)
      if (inventory?.canAddCustomPage === false) {
        importState.value = {
          status: 'error',
          message: `自定义符文页已满（${num(inventory.customPageCount)}/${num(inventory.ownedPageCount)}）：请在客户端删掉一个符文页后重试`
        }
        return
      }

      await importRunePage(body)
      importState.value = { status: 'done', message: `已导入符文页「${name}」` }
    } catch (error) {
      importState.value = { status: 'error', message: `导入失败：${errorMessage(error)}` }
    }
  }

  /* ------------------------------------------------------------------ 推荐出装 */

  function localParticipant(
    game: Game,
    puuid: string,
    summonerId: number
  ): Participant | undefined {
    const identity = (game.participantIdentities ?? []).find((entry) => {
      const player = entry?.player
      if (!player) return false
      if (puuid && player.puuid === puuid) return true
      return Boolean(summonerId) && player.summonerId === summonerId
    })
    if (!identity) return undefined
    return (game.participants ?? []).find(
      (participant) => participant.participantId === identity.participantId
    )
  }

  function itemIdOf(participant: Participant, index: number): number {
    const stats = participant.stats as unknown as Record<string, unknown> | undefined
    return num(stats?.[`item${index}`])
  }

  /**
   * 官方推荐装接口不存在（DDragon recommended 为空、LCU recommendedItemDefaults 也是空数组），
   * 这里用「我自己近 20 局里玩这个英雄的常用出装」聚合：统计 item0..item5 出现次数取前 6，
   * 金币用 getLcuItems() 的 priceTotal 求和。
   */
  async function loadBuild(championId: number): Promise<void> {
    if (!championId) {
      build.value = null
      return
    }
    try {
      const matches = await getCurrentSummonerMatches<Matches>({ begIndex: 0, endIndex: 19 })
      const games = matches?.games?.games ?? []
      const puuid = str(summoner.profile?.puuid)
      const summonerId = num(summoner.profile?.summonerId)
      const counts = new Map<number, number>()
      let sample = 0

      for (const game of games) {
        const participant = localParticipant(game, puuid, summonerId)
        if (!participant || num(participant.championId) !== championId) continue
        sample += 1
        for (let index = 0; index < 6; index += 1) {
          const itemId = itemIdOf(participant, index)
          if (itemId > 0) counts.set(itemId, (counts.get(itemId) ?? 0) + 1)
        }
      }

      // 次数相同时保持插入顺序（即对局里的出装顺序：item0 先出现），同次数不再按 id 排
      const ids = [...counts.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([id]) => id)

      // 国服官方推荐已经到了就不要用「自己的历史」覆盖它
      if (!strategyBuild.value?.ok) {
        build.value = {
          items: ids.map((id) => ({ id, name: str(items.value[id]?.name) })),
          price: ids.reduce((total, id) => total + num(items.value[id]?.priceTotal), 0),
          sample
        }
      }
    } catch {
      // 拿不到对局历史：面板回落到设计稿的 6 个序号占位（不显示总价）
      build.value = null
    }
  }

  const buildPriceText = computed(() => {
    if (!build.value?.items.length || !build.value.price) return ''
    return `总价 ${groupNumber(build.value.price)}`
  })

  /** 出装图标走 DDragon（getItemIconUrl），拿不到就显示序号占位 */
  const buildIcons = computed<Record<number, string>>(() => {
    const map: Record<number, string> = {}
    for (const item of build.value?.items ?? []) {
      const url = getItemIconUrl(item.id)
      if (url) map[item.id] = url
    }
    return map
  })

  /* ------------------------------------------------------------------ 名字 / 段位补齐 */

  async function loadNames(current: ChampSelectSession): Promise<void> {
    const puuids = Array.from(
      new Set(
        playersOf(current)
          .map((player) => str(player.puuid))
          .filter((puuid) => puuid.length > 0)
      )
    )
    if (!puuids.length) return
    const list = await getSummonersByPuuids(puuids)
    if (!Array.isArray(list)) return
    const next: Record<string, SummonerProfile> = { ...profiles.value }
    for (const profile of list) {
      if (profile?.puuid) next[profile.puuid] = profile
    }
    profiles.value = next
  }

  async function loadTiers(current: ChampSelectSession): Promise<void> {
    const ids = new Set<number>()
    for (const player of playersOf(current)) {
      const fromSession = num(player.summonerId)
      if (fromSession > 0) ids.add(fromSession)
      const puuid = str(player.puuid)
      const fromProfile = puuid ? num(profiles.value[puuid]?.summonerId) : 0
      if (fromProfile > 0) ids.add(fromProfile)
    }
    if (!ids.size) return
    const list: BulkTier[] = await getBulkTiers([...ids], ['RANKED_SOLO_5x5', 'RANKED_FLEX_SR'])
    if (!Array.isArray(list)) return
    const next: Record<number, string> = {}
    const keys: Record<number, string> = {}
    const flex: Record<number, string> = {}
    for (const entry of list) {
      const tiers = entry?.achievedTiers ?? []
      const solo = tiers.find((tier) => tier.queueType === 'RANKED_SOLO_5x5' && tier.tier)
      const flexTier = tiers.find((tier) => tier.queueType === 'RANKED_FLEX_SR' && tier.tier)
      next[entry.summonerId] = solo
        ? rankLabel(solo.tier, ROMAN[num(solo.division)] ?? String(solo.division))
        : '未定级'
      keys[entry.summonerId] = solo ? str(solo.tier) : ''
      flex[entry.summonerId] = flexTier
        ? rankLabel(flexTier.tier, ROMAN[num(flexTier.division)] ?? String(flexTier.division))
        : '未定级'
    }
    tierText.value = next
    tierKeys.value = keys
    flexText.value = flex
  }

  /**
   * 拉每个人的近期 20 局（SGP SUMMARY），算成玩家卡要的胜率 / KDA / Akari / 英雄池 / 近 5 局。
   * 10 个人各一次请求；拉过的 puuid 不再重复（1 秒轮询不会打爆 SGP）。
   */
  async function loadSummaries(current: ChampSelectSession): Promise<void> {
    for (const player of playersOf(current)) {
      const puuid = str(player.puuid)
      if (!puuid || summaryRequested.has(puuid)) continue
      summaryRequested.add(puuid)
      const result = await sgpGetMatchHistorySummary<{ games?: unknown[] }>(puuid, {
        startIndex: 0,
        count: 20
      })
      if (result.status !== 200 || !Array.isArray(result.data?.games)) {
        summaryRequested.delete(puuid)
        continue
      }
      const games = sgpGamesToLcu(result.data.games as SgpGameSummary[])
      summaries.value = { ...summaries.value, [puuid]: summarizePlayer(games, puuid) }
    }
  }

  /** 名单没变就不重复请求（1s 轮询里只有第一次会真的发批量名字/段位） */
  let enrichmentKey = ''
  async function ensureEnrichment(current: ChampSelectSession): Promise<void> {
    const key = playersOf(current)
      .map((player) => `${num(player.cellId)}:${str(player.puuid)}:${num(player.summonerId)}`)
      .join('|')
    if (key === enrichmentKey) return
    enrichmentKey = key
    try {
      await loadNames(current)
      await loadTiers(current)
      // 近期战绩比较慢（每人一次 SGP），放在最后且失败不影响名字/段位
      void loadSummaries(current)
    } catch {
      // 名字/段位拿不到就显示「未知玩家」「未定级」；放开标记，下一轮 1s 轮询会重试
      enrichmentKey = ''
    }
  }

  /* ------------------------------------------------------------------ 轮询 */

  /** 网格补拉只做一次（选人结束/新一局时复位） */
  let gridRetried = false

  /**
   * DEV 预览：外部注入一个「假的选人会话」（用真实对局造出来的，见 ./devSession.ts）。
   * 设了之后轮询不再打 LCU，但**后续所有派生逻辑（玩家卡、阵容、预测）照原样跑** —— 这样看到的
   * 就是真实页面 + 真实数据，只有「正在选人」这个上下文是造的。
   */
  const sessionOverride = ref<ChampSelectSession | null>(null)

  async function applySession(current: ChampSelectSession): Promise<void> {
    session.value = current
    status.value = 'active'
    if (!gridRetried && !Object.keys(grid.value).length) {
      gridRetried = true
      void loadStatic()
    }
    await ensureEnrichment(current)
  }

  /** 注入预览会话；传 null 恢复真实轮询 */
  async function useSessionPreview(injected: ChampSelectSession | null): Promise<void> {
    sessionOverride.value = injected
    if (injected) await applySession(injected)
  }

  async function pollSession(): Promise<void> {
    if (sessionOverride.value) {
      await applySession(sessionOverride.value)
      return
    }
    const response = await getChampSelectSession()
    // status 0 = 请求本身失败（客户端没起来 / 连接断了）
    if (response.status === 0) {
      status.value = 'offline'
      session.value = null
      return
    }
    // 404 = 当前不在选人阶段，是正常状态，不是错误
    if (response.status === 404 || !response.ok || !response.data) {
      if (response.status === 404) {
        status.value = 'idle'
        session.value = null
        gridRetried = false
      } else if (status.value !== 'active') {
        status.value = 'idle'
      }
      return
    }
    const current = response.data
    if (!(current.myTeam?.length || current.theirTeam?.length)) {
      status.value = 'idle'
      session.value = null
      return
    }
    session.value = current
    status.value = 'active'
    /*
     * 选人网格（/lol-champ-select/v1/all-grid-champions）只在选人期间可用，
     * 而 loadStatic() 是页面 mount 时跑的（那时通常还没进选人）→ 网格是空的。
     * 所以第一次进选人补拉一次（只补一次，避免每秒重试）。
     */
    if (!gridRetried && !Object.keys(grid.value).length) {
      gridRetried = true
      void loadStatic()
    }
    // 每轮都看一眼大厅：开黑信息只在「排队前那几个人」时才有效，进对局后大厅变整队就不采信了
    void captureLobby()
    await ensureEnrichment(current)
  }

  const sessionPolling = usePolling(pollSession, 1000)

  /* ------------------------------------------------------------------ 自动接受对局 */

  /** 同一次准备确认只接受一次 */
  const accepted = ref(false)

  async function pollReadyCheck(): Promise<void> {
    const response = await getReadyCheck()
    // 用户可能在请求在途时关掉了开关：这里再确认一次，关掉后绝不接受对局
    if (!autoAccept.value || !readyCheckPolling.active.value) return
    if (!response.ok || !response.data) {
      accepted.value = false
      return
    }
    if (str(response.data.state) !== 'InProgress') {
      accepted.value = false
      return
    }
    if (accepted.value) return
    accepted.value = true
    try {
      await acceptReadyCheck()
      autoAcceptFailed.value = false
      autoAcceptMessage.value = '已自动接受对局'
    } catch (error) {
      // 失败后放开重试（下一轮还在 InProgress 就再试一次）
      accepted.value = false
      autoAcceptFailed.value = true
      autoAcceptMessage.value = `自动接受失败：${errorMessage(error)}`
    }
  }

  /** 只在开关打开时启动；stop() 会清掉定时器，在途的那一次请求回来后也会被上面的判断挡掉 */
  const readyCheckPolling = usePolling(pollReadyCheck, 1000)

  watch(autoAccept, (on) => {
    if (on) {
      autoAcceptMessage.value = ''
      autoAcceptFailed.value = false
      readyCheckPolling.start()
    } else {
      readyCheckPolling.stop()
      autoAcceptMessage.value = ''
      autoAcceptFailed.value = false
      accepted.value = false
    }
  })

  /** 英雄换了才重新拉推荐符文 + 出装（不要把 1s 轮询变成 20 局历史请求） */
  watch(
    myChampionId,
    (championId) => {
      importState.value = { status: 'idle', message: '' }
      strategyBuild.value = null
      if (!championId) {
        recommended.value = []
        build.value = null
        return
      }
      // 官方推荐先发（命中缓存时 0ms）；自己历史的聚合后发且带守卫，不会覆盖官方数据
      void loadStrategy(championId)
      void loadRunes(championId)
      void loadBuild(championId)
    },
    { immediate: true }
  )

  onMounted(async () => {
    sessionPolling.start()
    await Promise.allSettled([ensureDdragon(), loadStatic(), summoner.load()])
    // 静态数据（装备金币/熟练度）到位后再算一次出装，避免总价/名字是空的
    if (myChampionId.value) void loadBuild(myChampionId.value)
  })

  return {
    // DEV 预览（用真实对局造一个选人会话，看真实页面）
    useSessionPreview,
    // 页面状态
    status,
    phaseChip,
    timerText,
    activeStep,
    // 队列 / 双方对比
    queueLabel,
    queueSub,
    composition,
    prediction,
    // 双方阵容
    blueTeam,
    redTeam,
    banTotal,
    // 我的选择
    myPick,
    myChampionId,
    // 推荐符文 / 出装
    runeRows,
    runeError,
    build,
    buildPriceText,
    buildNote,
    buildIcons,
    importState,
    canImport,
    importRunes,
    // 自动接受
    autoAccept,
    autoAcceptMessage,
    autoAcceptFailed
  }
}

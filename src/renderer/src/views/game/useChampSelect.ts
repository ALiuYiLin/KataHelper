import { computed, onMounted, ref, watch, type Ref } from 'vue'
import {
  acceptReadyCheck,
  getBulkTiers,
  getChampSelectGridChampions,
  getChampSelectSession,
  getCurrentSummonerMatches,
  getLcuItems,
  getLocalChampionMastery,
  getReadyCheck,
  getRecommendedPerkPages,
  getSummonersByPuuids,
  importRunePage
} from '@renderer/api'
import { getChampionInfo, getGameVersion, getSummonerSpell } from '@renderer/api/ddragon'
import { getItemIconUrl, getSpellIconUrl } from '@renderer/store'
import { useChampionStore } from '@renderer/store/champion'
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
import { matchPartyGroup, slotPartyGroup } from './mock'
import type {
  BuildView,
  ChampView,
  ImportState,
  MyPickView,
  PageStatus,
  PlayerView,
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
  status: Ref<PageStatus>
  phaseChip: Ref<string>
  timerText: Ref<string>
  activeStep: Ref<number>
  blueTeam: Ref<TeamView>
  redTeam: Ref<TeamView>
  banTotal: Ref<number>
  myPick: Ref<MyPickView>
  myChampionId: Ref<number>
  runeRows: Ref<RuneRowView[]>
  runeError: Ref<string>
  build: Ref<BuildView | null>
  buildPriceText: Ref<string>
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

  const status = ref<PageStatus>('loading')
  const session = ref<ChampSelectSession | null>(null)

  const profiles = ref<Record<string, SummonerProfile>>({})
  const tierText = ref<Record<number, string>>({})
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
     * TODO(数据源): LCU 选人会话不提供开黑分组（`/lol-champ-select/v1/session` 里没有 party 字段，
     * `/lol-lobby/v2/lobby/members` 只在进入对局前的大厅可用），所以分组只能用 ./mock.ts 的编组方案。
     *
     * 这里先按名字匹配真实玩家：只要有一位**已知名字**的玩家命中设计稿名单，就整队按名字认
     * （认不出的就是设计稿里的「无标记」）；整队一个都对不上（国服名字与设计稿不同）才退回
     * 槽位顺序（蓝 2+2+1 / 红 3+1+1）。名字还没补齐（「未知玩家」）时不打组队标记。
     */
    const rows = team.map((player) => {
      const puuid = str(player.puuid)
      const profile = puuid ? profiles.value[puuid] : undefined
      const hasCellId = typeof player.cellId === 'number'
      const cellId = num(player.cellId)
      // cellId 缺失的玩家不能当成自己（cellId=0 是合法格子号）
      const isMe = hasCellId && cellId === myCellId.value
      const name = str(profile?.gameName) || (isMe ? summoner.gameName : '') || '未知玩家'
      const matched = name === '未知玩家' ? null : matchPartyGroup(side, name)
      return { player, profile, cellId, isMe, name, matched }
    })
    const nameMatched = rows.some((row) => row.matched !== null)

    return rows.map(({ player, profile, cellId, isMe, name, matched }, index) => {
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
        // 胜率只有自己能算（summoner store 的单双排数据）
        winRate: isMe && summoner.solo ? `胜率 ${summoner.soloWinRate}%` : undefined,
        order: order[index] ?? index + 1,
        position: POSITION_LABEL[position] ?? '',
        pick: champView(pickId),
        championLocked: num(player.championId) > 0,
        profileIcon: profileIconUrl(num(profile?.profileIconId)),
        party: (nameMatched ? matched : slotPartyGroup(side, index)) ?? undefined
      } satisfies PlayerView
    })
  }

  const blueTeam = computed<TeamView>(() => ({
    side: 'blue',
    name: '蓝色方',
    badge: '己方',
    players: playerRows(myTeam.value, 'blue'),
    bans: banViews(session.value?.bans?.myTeamBans)
  }))

  const redTeam = computed<TeamView>(() => ({
    side: 'red',
    name: '红色方',
    badge: '敌方',
    players: playerRows(theirTeam.value, 'red'),
    bans: banViews(session.value?.bans?.theirTeamBans)
  }))

  /** 设计稿「已禁用 5 / 10」的分母：优先 session.bans.numBans，拿不到用双方实际禁选数 */
  const banTotal = computed(() => {
    const bans = session.value?.bans
    const declared = num(bans?.numBans)
    if (declared > 0) return declared
    return (bans?.myTeamBans?.length ?? 0) + (bans?.theirTeamBans?.length ?? 0)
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
    const level = num(entry?.masteryLevel)
    const points = num(entry?.masteryPoints)
    if (!level && !points) return '暂无该英雄熟练度'
    const parts = [`熟练度 ${level} 级`, `${groupNumber(points)} 点`]
    const grade = str(masteries.value[myChampionId.value]?.highestGrade)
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

  /** 导入符文页（用户点按钮才执行；名称用「卡特助手 · 英雄名」） */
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
    importState.value = { status: 'loading', message: '正在导入符文页…' }
    try {
      await importRunePage({ name, primaryStyleId, subStyleId, selectedPerkIds })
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

      build.value = {
        items: ids.map((id) => ({ id, name: str(items.value[id]?.name) })),
        price: ids.reduce((total, id) => total + num(items.value[id]?.priceTotal), 0),
        sample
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
    const list: BulkTier[] = await getBulkTiers([...ids], ['RANKED_SOLO_5x5'])
    if (!Array.isArray(list)) return
    const next: Record<number, string> = {}
    for (const entry of list) {
      const solo = (entry?.achievedTiers ?? []).find(
        (tier) => tier.queueType === 'RANKED_SOLO_5x5' && tier.tier
      )
      next[entry.summonerId] = solo
        ? rankLabel(solo.tier, ROMAN[num(solo.division)] ?? String(solo.division))
        : '未定级'
    }
    tierText.value = next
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
    } catch {
      // 名字/段位拿不到就显示「未知玩家」「未定级」；放开标记，下一轮 1s 轮询会重试
      enrichmentKey = ''
    }
  }

  /* ------------------------------------------------------------------ 轮询 */

  async function pollSession(): Promise<void> {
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
      if (!championId) {
        recommended.value = []
        build.value = null
        return
      }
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
    // 页面状态
    status,
    phaseChip,
    timerText,
    activeStep,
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

/**
 * 巅峰榜数据层：拉王者/宗师/大师三档 → 按 LP 合并成总榜 → 懒解析名字头像 → 算我的名次。
 *
 * 代码原样从 `views/rank/index.vue` 搬过来（只把 `queue` / `page` 改成入参），
 * 行为与拆分前逐字一致。
 */
import { computed, reactive, ref, watch, type Ref } from 'vue'
import {
  getApexLeague,
  getChallengerLaddersEnabled,
  getLeagueLadders,
  getSocialLeaderboard,
  getSummonersByPuuids
} from '@renderer/api'
import { getGameVersion } from '@renderer/api/ddragon'
import { useGameStore } from '@renderer/store/game'
import { useSummonerStore } from '@renderer/store/summoner'
import { useConnectedEffect } from '@renderer/utils/connection'
import { rankLabel, totalGames, winRate } from '@renderer/utils/rank'
import type { ApexStanding, SummonerProfile } from '@renderer/types/lcu'

/**
 * 队列 tab → LCU 的天梯队列类型（`LolRankedLeagueQueueType`）。
 * 大乱斗没有天梯：`getChallengerLaddersEnabled()` 的返回里没有它，apex-leagues 传 RANKED_ARAM
 * 也会直接 400（"RANKED_ARAM is not a valid LolRankedLeagueQueueType"），所以保持 null → 空状态。
 */
const QUEUE_TYPES: Record<string, string | null> = {
  solo: 'RANKED_SOLO_5x5',
  flex: 'RANKED_FLEX_SR',
  aram: null
}

/**
 * 巅峰榜的三档。设计稿没有 tier 选择器，但真实榜单里本来就同时有王者/宗师/大师，
 * 所以三档各取前 200 条、按 LP 合并成一张总榜 —— 天梯本身就是按 LP 排序的
 * （王者 ≥500、宗师 ≥200、大师 ≥0），跨档按 LP 降序不会错序。
 */
const APEX_TIERS = ['CHALLENGER', 'GRANDMASTER', 'MASTER'] as const

const PAGE_SIZE = 7
/** 页码按钮个数：设计稿是 3 个，真实榜单约 29 页，用滑动窗口保持同样的宽度 */
const PAGE_BUTTONS = 3

/** 趋势柱：设计稿里 5 根柱子从浅到深 */
const SPARK_OPACITY = [0.35, 0.48, 0.61, 0.74, 0.87]
/** 趋势柱的根数与高度范围（设计稿容器高 24px） */
const SPARK_BARS = 5
const SPARK_MIN = 8
const SPARK_MAX = 22

/** 名字解析不出来时的兜底（standings.summonerName 实测是空字符串） */
const UNKNOWN_SUMMONER = '未知召唤师'

/** 空状态文案：设计稿没有空状态，为了不编数据补的两句 */
const EMPTY_NO_LADDER = '该队列暂无天梯榜单'
const EMPTY_LOAD_FAILED = '榜单数据获取失败'

/** 头像兜底色块：按 puuid 哈希取稳定色，只用 token */
const AVATAR_COLORS = [
  'var(--bg-hover)',
  'var(--slot)',
  'var(--bg-elevated)',
  'var(--border-strong)',
  'var(--blade-soft)'
]

/** 各段位在设计稿里的强调色（tokens.css 里没有对应变量，集中在这里） */
const TIER_COLOR: Record<string, string> = {
  IRON: 'var(--text-muted)',
  BRONZE: '#b07d5a',
  SILVER: 'var(--text-secondary)',
  GOLD: '#c8aa6e',
  PLATINUM: '#4bc0a5',
  EMERALD: '#4bc0a5',
  DIAMOND: 'var(--blade-strong)',
  MASTER: 'var(--blade-strong)',
  GRANDMASTER: '#b34ae0',
  CHALLENGER: 'var(--blade-gold)'
}

export interface LadderEntry {
  /** 只用于 :key 与定位自己，不渲染 */
  puuid: string
  rank: number
  name: string
  tag: string
  initial: string
  color: string
  /** DDragon 头像 URL；空串表示没有图，Avatar 退回首字色块 */
  iconSrc: string
  tier: string
  division?: string
  lp: number
  winRate: number
  games: number
  /** 5 根趋势柱的高度（设计稿的 24px 高容器内），由真实的名次变化推导 */
  spark: number[]
}

/** 好友榜原始行（段位分布 + 我的名次兜底都用它） */
export interface FriendRow {
  puuid?: string
  tier?: string
  division?: string
  leaguePoints?: number
  wins?: number
  leaderboardPosition?: number
  availability?: string
}

export interface UseLadderOptions {
  /** 队列 tab 值（solo / flex / aram） */
  queue: Ref<string | number>
  /** 当前页码 */
  page: Ref<number>
}

export function useLadder(options: UseLadderOptions) {
  const summoner = useSummonerStore()
  const gameStore = useGameStore()

  /** 合并后的完整榜单（王者+宗师+大师，最多约 1 万条） */
  const standings = ref<ApexStanding[]>([])
  const loading = ref(false)
  /** challenger-ladders-enabled 的结果；null = 没拿到，按 QUEUE_TYPES 判断 */
  const ladderQueues = ref<string[] | null>(null)
  /** 我的真实名次；null = 三条路都没拿到，页面显示占位符 */
  const myRank = ref<{ rank: number; percentile: string } | null>(null)
  /** 好友榜原始行（段位分布用） */
  const friendRows = ref<FriendRow[]>([])

  /**
   * puuid → 召唤师资料（批量接口拿到的 gameName / tagLine / profileIconId），跨 tab 复用。
   * 用 reactive 是为了让名字/头像**异步解析完之后自动重渲染**（下面的 rows 是 computed）。
   */
  const profileCache = reactive<Record<string, SummonerProfile>>({})
  /** 请求序号：切 tab 很快时用来丢弃过期响应 */
  let latestRequest = 0

  /** 行数据由「榜单 + 名字缓存」推出来，所以补到名字会自动刷新 */
  const rows = computed<LadderEntry[]>(() =>
    standings.value.map((standing, index) => toEntry(standing, index + 1))
  )

  function tierColor(tier?: string | null): string {
    return TIER_COLOR[(tier ?? '').toUpperCase()] ?? 'var(--text-secondary)'
  }

  function tierLabelOf(entry: { tier: string; division?: string }): string {
    return rankLabel(entry.tier, entry.division)
  }

  function avatarColorOf(seed: string): string {
    let hash = 0
    for (let index = 0; index < seed.length; index++) {
      hash = (hash * 31 + seed.charCodeAt(index)) >>> 0
    }
    return AVATAR_COLORS[hash % AVATAR_COLORS.length]
  }

  /** 头像走 DDragon；版本号为空（还没连过客户端）时不显示图片，退回首字 */
  function profileIconUrl(profile?: SummonerProfile): string {
    const iconId = profile?.profileIconId
    if (!gameStore.version || !iconId) return ''
    return `https://ddragon.leagueoflegends.com/cdn/${gameStore.version}/img/profileicon/${iconId}.png`
  }

  /** 名次变化：正数表示名次上升。positionDelta 实测全是 0，优先用 previousPosition / position 自己算 */
  function positionDeltaOf(standing: ApexStanding): number {
    const previous = standing.previousPosition ?? 0
    if (previous > 0 && standing.position > 0) return previous - standing.position
    return standing.positionDelta ?? 0
  }

  /**
   * 设计稿的 5 根趋势柱。LCU 没有历史名次序列，只有「名次相对上次的变化」，
   * 所以柱子形状由这个真实变化推导：名次上升 → 递增、下降 → 递减、没变 → 等高。
   */
  function sparkOf(standing: ApexStanding): number[] {
    const delta = positionDeltaOf(standing)
    const span = Math.min(SPARK_MAX - SPARK_MIN, Math.abs(delta) * 2)
    return Array.from({ length: SPARK_BARS }, (_, index) => {
      const step = (index + 1) / SPARK_BARS
      if (delta > 0) return Math.round(SPARK_MIN + span * step)
      if (delta < 0) return Math.round(SPARK_MIN + span * (1 - step))
      return Math.round((SPARK_MIN + SPARK_MAX) / 2)
    })
  }

  function toEntry(standing: ApexStanding, rank: number): LadderEntry {
    const profile = profileCache[standing.puuid]
    // standings.summonerName 实测是空字符串，名字要用 getSummonersByPuuids 解析
    const name = profile?.gameName || standing.summonerName || UNKNOWN_SUMMONER
    const tagLine = profile?.tagLine
    return {
      puuid: standing.puuid,
      rank,
      name,
      tag: tagLine ? `#${tagLine}` : '',
      initial: Array.from(name)[0] ?? '?',
      color: avatarColorOf(standing.puuid || name),
      iconSrc: profileIconUrl(profile),
      tier: standing.tier,
      // apex standings 里的 division 是平台（实测 "NA"），不是罗马小段位
      division: undefined,
      lp: standing.leaguePoints ?? 0,
      winRate: winRate(standing.wins, standing.losses),
      games: totalGames(standing.wins, standing.losses),
      spark: sparkOf(standing)
    }
  }

  /** 批量补名字/头像：实测一次请求能拿整个榜（200 个 puuid）的完整资料 */
  async function resolveProfiles(puuids: string[]): Promise<void> {
    const missing = Array.from(new Set(puuids.filter((puuid) => puuid && !profileCache[puuid])))
    if (!missing.length) return
    try {
      const profiles = await getSummonersByPuuids(missing)
      profiles.forEach((profile) => {
        if (profile?.puuid) profileCache[profile.puuid] = profile
      })
    } catch {
      // 解析名字失败不致命：退回首字色块 + 「未知召唤师」
    }
  }

  /** 百分位 = 名次 / 该榜单人数（是「所在榜单内」的百分位，不是全服百分位） */
  function setMyRank(rank?: number, total?: number): void {
    if (!rank || !total) return
    myRank.value = { rank, percentile: `前 ${Math.max(1, Math.round((rank / total) * 100))}%` }
  }

  /**
   * 我的真实名次，三条路依次尝试（王者榜里通常找不到自己）：
   * 1. apex standings 里按自己的 puuid 找；
   * 2. `getLeagueLadders(myPuuid)` 里找包含自己的那个榜；
   * 3. 好友榜 `getSocialLeaderboard(queueType)` 里找自己。
   * 三条都拿不到 → 保持 null（不再编一个假名次）。
   */
  async function resolveMyRank(queueType: string, apexRows: LadderEntry[]): Promise<void> {
    const myPuuid = summoner.profile?.puuid
    if (!myPuuid) return
    const apexHit = apexRows.find((row) => row.puuid === myPuuid)
    if (apexHit) {
      setMyRank(apexHit.rank, apexRows.length)
      return
    }
    try {
      const ladders = await getLeagueLadders(myPuuid)
      const ladder = (ladders ?? []).find(
        (item) => item.queueType === queueType && (item.divisions?.length ?? 0) > 0
      )
      const divisionRows = ladder?.divisions?.[0]?.standings ?? []
      const self = divisionRows.find((item) => item.puuid === myPuuid)
      if (self) {
        setMyRank(self.position, divisionRows.length)
        return
      }
    } catch {
      // 段位榜拿不到就继续走好友榜
    }
    try {
      const social = await getSocialLeaderboard(queueType)
      const boardRows = social?.rowData ?? []
      const self = boardRows.find((item) => item.puuid === myPuuid)
      if (self) setMyRank(self.leaderboardPosition, boardRows.length)
    } catch {
      // 三条路都失败：保持 null
    }
  }

  /** 三档各取一次，按 LP 合并成一张总榜并按 LP 降序（每档上限 200 条，总榜最多 600 人） */
  async function fetchApexLadder(queueType: string): Promise<ApexStanding[]> {
    const results = await Promise.allSettled(
      APEX_TIERS.map((tier) => getApexLeague(queueType, tier))
    )
    const merged: ApexStanding[] = []
    const seen = new Set<string>()
    for (const result of results) {
      if (result.status !== 'fulfilled') continue
      for (const standing of result.value?.divisions?.[0]?.standings ?? []) {
        if (!standing?.puuid || seen.has(standing.puuid)) continue
        seen.add(standing.puuid)
        merged.push(standing)
      }
    }
    // 王者 ≥500 LP、宗师 ≥200、大师 ≥0，跨档按 LP 降序就是天梯顺序
    merged.sort((a, b) => (b.leaguePoints ?? 0) - (a.leaguePoints ?? 0))
    return merged
  }

  /**
   * 只解析「要渲染的那几条」（前三 + 当前页 7 条）。
   * 合并后的榜单上万条，一次性把 puuid 全丢给批量接口会被拒，所以按页懒解析。
   */
  async function resolveVisibleProfiles(): Promise<void> {
    const puuids = [
      ...new Set([...rows.value.slice(0, 3), ...visibleRows.value].map((row) => row.puuid))
    ]
    await resolveProfiles(puuids)
  }

  async function loadLadder(): Promise<void> {
    const queueType = QUEUE_TYPES[String(options.queue.value)] ?? null
    const requestId = ++latestRequest
    myRank.value = null
    friendRows.value = []
    if (!queueType) {
      standings.value = []
      loading.value = false
      return
    }
    loading.value = true
    try {
      // 好友榜：段位分布要用，同时也是「我的名次」的兜底来源，跟队列一起取
      const social = await getSocialLeaderboard(queueType).catch(() => null)
      if (requestId !== latestRequest) return
      friendRows.value = (social?.rowData ?? []) as FriendRow[]

      const list = await fetchApexLadder(queueType)
      if (requestId !== latestRequest) return
      standings.value = list
      await resolveVisibleProfiles()
      if (requestId !== latestRequest) return
      await resolveMyRank(queueType, rows.value)
    } catch {
      if (requestId !== latestRequest) return
      standings.value = []
      myRank.value = null
    } finally {
      if (requestId === latestRequest) loading.value = false
    }
  }

  const queueType = computed(() => QUEUE_TYPES[String(options.queue.value)] ?? null)

  /** 该队列有没有天梯：以 challenger-ladders-enabled 为准，拿不到就按 QUEUE_TYPES 判断 */
  const hasLadder = computed(() => {
    if (!queueType.value) return false
    if (!ladderQueues.value) return true
    return ladderQueues.value.includes(queueType.value)
  })

  const totalPages = computed(() => Math.max(1, Math.ceil(rows.value.length / PAGE_SIZE)))

  const visibleRows = computed<LadderEntry[]>(() =>
    rows.value.slice((options.page.value - 1) * PAGE_SIZE, options.page.value * PAGE_SIZE)
  )

  /** 领奖台顺序照设计稿：2 / 1 / 3 */
  const podium = computed<LadderEntry[]>(() => {
    const top = rows.value.slice(0, 3)
    return [top[1], top[0], top[2]].filter((entry): entry is LadderEntry => Boolean(entry))
  })

  /** 页码滑动窗口：始终 3 个按钮（榜单只有 1 页时就 1 个） */
  const pageButtons = computed<number[]>(() => {
    const total = totalPages.value
    const start = Math.min(
      Math.max(1, options.page.value - 1),
      Math.max(1, total - (PAGE_BUTTONS - 1))
    )
    return Array.from({ length: Math.min(PAGE_BUTTONS, total) }, (_, index) => start + index)
  })

  const showEmpty = computed(() => !hasLadder.value || (!loading.value && rows.value.length === 0))
  const emptyText = computed(() => (hasLadder.value ? EMPTY_LOAD_FAILED : EMPTY_NO_LADDER))

  const myRankDisplay = computed<{ rank: number | null; percentile: string }>(() => ({
    rank: myRank.value?.rank ?? null,
    percentile: myRank.value?.percentile ?? '—'
  }))

  // 切队列：回第 1 页并重拉
  watch(options.queue, () => {
    options.page.value = 1
    void loadLadder()
  })

  // 翻页时补当前页的名字（名字是按页懒解析的）
  watch(options.page, () => {
    void resolveVisibleProfiles()
  })

  watch(totalPages, (total) => {
    if (options.page.value > total) options.page.value = total
  })

  // 页面会在自动连接完成之前就 mount（这时 appPort 还是 null，请求必然失败），
  // 所以天梯与「我的排名」都等连上之后再拉；客户端重启后重新连上也会再跑一次
  useConnectedEffect(async () => {
    await summoner.load()
    // 头像走 DDragon，需要版本号；直接进这一页时 gameStore.version 还是空的
    if (!gameStore.version) {
      try {
        const versions = await getGameVersion<string[]>()
        gameStore.version = versions[0] ?? ''
      } catch {
        // 拿不到版本号就不显示头像，退回首字色块
      }
    }
    // 哪些队列有天梯（大乱斗不在列表里）；这一条拿不到就退回 QUEUE_TYPES 的判断
    try {
      ladderQueues.value = await getChallengerLaddersEnabled()
    } catch {
      ladderQueues.value = null
    }
    await loadLadder()
  })

  return {
    // 数据
    rows,
    visibleRows,
    podium,
    pageButtons,
    totalPages,
    showEmpty,
    emptyText,
    myRankDisplay,
    loading,
    friendRows,
    // 工具（页面拼 vm 要用）
    tierColor,
    tierLabelOf,
    SPARK_OPACITY,
    loadLadder
  }
}

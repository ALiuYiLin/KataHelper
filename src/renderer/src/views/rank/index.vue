<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import AppIcon from '@renderer/components/AppIcon.vue'
import Avatar from '@renderer/components/ui/Avatar.vue'
import Chip from '@renderer/components/ui/Chip.vue'
import SectionHeader from '@renderer/components/ui/SectionHeader.vue'
import Segmented from '@renderer/components/ui/Segmented.vue'
import StatusCard from '@renderer/components/ui/StatusCard.vue'
import type { SegmentOption } from '@renderer/components/ui/types'
import {
  getApexLeague,
  getChallengerLaddersEnabled,
  getLeagueLadders,
  getSocialLeaderboard,
  getSummonersByPuuids
} from '@renderer/api'
import { getGameVersion } from '@renderer/api/ddragon'
import { useConfigStore } from '@renderer/store/config'
import { useGameStore } from '@renderer/store/game'
import { useSummonerStore } from '@renderer/store/summoner'
import type { ApexStanding, SummonerProfile } from '@renderer/types/lcu'
import type { HighestRankedEntry } from '@renderer/types/rank'
import { useConnectedEffect, useConnection } from '@renderer/utils/connection'
import { groupNumber } from '@renderer/utils/format'
import { rankLabel, totalGames, winRate } from '@renderer/utils/rank'

const summoner = useSummonerStore()
const configStore = useConfigStore()
const gameStore = useGameStore()

/** 设计稿顶栏里的 单双排 / 灵活组排 / 大乱斗（顶栏由 layout 提供，这里放进内容区） */
const QUEUES: SegmentOption[] = [
  { label: '单双排', value: 'solo' },
  { label: '灵活组排', value: 'flex' },
  { label: '大乱斗', value: 'aram' }
]
const queue = ref<string | number>('solo')
const page = ref(1)

/**
 * 队列 tab → LCU 的天梯队列类型（`LolRankedLeagueQueueType`）。
 * 大乱斗没有天梯：`getChallengerLaddersEnabled()` 的返回里没有它，apex-leagues 传 RANKED_ARAM
 * 也会直接 400（"RANKED_ARAM is not a valid LolRankedLeagueQueueType"），
 * 所以这里保持 null → 页面走空状态，不编数据。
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
/** 页码按钮个数：设计稿是 3 个（对应当时 3 页 mock），真实榜单约 29 页，用滑动窗口保持同样的宽度 */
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

/** 头像兜底色块：设计稿那批色值 tokens.css 里没有，这里只用 token，按 puuid 哈希取稳定色 */
const AVATAR_COLORS = [
  'var(--bg-hover)',
  'var(--slot)',
  'var(--bg-elevated)',
  'var(--border-strong)',
  'var(--blade-soft)'
]

/**
 * 各段位在设计稿里的强调色。设计稿用了 宗师紫 / 翡翠青 / 黄金金 等色值，
 * tokens.css 里没有对应变量，集中在这里（其余颜色一律走 token）。
 */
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

interface LadderEntry {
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

/**
 * 段位分布：LCU 没有「全服」段位分布接口。
 * 但好友榜（social-leaderboard）里每位好友都带真实段位，所以这张卡改成
 * **好友段位分布** —— 数字全是真的，只是样本是好友而不是全服（副标题已注明）。
 */
const TIER_ORDER = [
  'CHALLENGER',
  'GRANDMASTER',
  'MASTER',
  'DIAMOND',
  'EMERALD',
  'PLATINUM',
  'GOLD',
  'SILVER',
  'BRONZE',
  'IRON',
  'NONE'
]

const TIER_SHORT: Record<string, string> = {
  CHALLENGER: '王者',
  GRANDMASTER: '宗师',
  MASTER: '大师',
  DIAMOND: '钻石',
  EMERALD: '翡翠',
  PLATINUM: '铂金',
  GOLD: '黄金',
  SILVER: '白银',
  BRONZE: '青铜',
  IRON: '黑铁',
  NONE: '未定级'
}

/** 好友榜原始行（段位分布 + 我的名次兜底都用它） */
interface FriendRow {
  puuid?: string
  tier?: string
  division?: string
  leaguePoints?: number
  wins?: number
  leaderboardPosition?: number
  availability?: string
}

const friendRows = ref<FriendRow[]>([])

interface DistributionRow {
  tier: string
  percent: string
  width: number
  color: string
}

const tierDistribution = computed<DistributionRow[]>(() => {
  const list = friendRows.value
  if (!list.length) return []
  const counts = new Map<string, number>()
  for (const row of list) {
    const tier = (row.tier ?? 'NONE').toUpperCase()
    counts.set(tier, (counts.get(tier) ?? 0) + 1)
  }
  const max = Math.max(...counts.values())
  // 设计稿里最宽的一条是 138px，按最大计数等比缩放
  return [...counts.entries()]
    .sort((a, b) => TIER_ORDER.indexOf(a[0]) - TIER_ORDER.indexOf(b[0]))
    .map(([tier, count]) => ({
      tier: TIER_SHORT[tier] ?? tier,
      percent: `${Math.round((count / list.length) * 100)}%`,
      width: Math.max(6, Math.round((count / max) * 138)),
      color: tierColor(tier)
    }))
})

/** 大段内 100 LP 晋一个小段，I 段满 100 LP 升入下一个大段 */
const DIVISION_LADDER = ['IV', 'III', 'II', 'I']
const TIER_LADDER = ['IRON', 'BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'EMERALD', 'DIAMOND']

/** 合并后的完整榜单（王者+宗师+大师，最多约 1 万条） */
const standings = ref<ApexStanding[]>([])
const loading = ref(false)
/** challenger-ladders-enabled 的结果；null = 没拿到，按 QUEUE_TYPES 判断 */
const ladderQueues = ref<string[] | null>(null)
/** 我的真实名次；null = 三条路都没拿到，页面显示占位符 */
const myRank = ref<{ rank: number; percentile: string } | null>(null)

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

/** 头像走 DDragon；`useGameStore().version` 为空（还没连过客户端）时不显示图片，退回首字 */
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
 * 设计稿的 5 根趋势柱。LCU 没有历史名次序列，只有「名次相对上次的变化」（positionDelta / previousPosition），
 * 所以柱子形状由这个真实变化推导：名次上升 → 递增、下降 → 递减、没变 → 等高。
 */
// TODO(数据源): 真实的历史名次曲线要自己按天存 standings（LCU 无历史接口）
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
    // apex standings 里的 division 是平台（实测 "NA"），不是罗马小段位；王者/宗师/大师本来也没有小段位
    division: undefined,
    lp: standing.leaguePoints ?? 0,
    winRate: winRate(standing.wins, standing.losses),
    games: totalGames(standing.wins, standing.losses),
    spark: sparkOf(standing)
  }
}

/** 批量补名字/头像：实测一次请求能拿整个榜（200 个 puuid）的完整资料，顺序与入参一致，但仍按 puuid 建索引 */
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
 * 1. getApexLeague 的 standings 里按自己的 puuid 找；
 * 2. getLeagueLadders(myPuuid) 里找包含自己的那个榜（同段位榜）；
 * 3. 好友榜 getSocialLeaderboard(queueType) 里找自己（实测 45 行里包含自己）。
 * 三条都拿不到 → 保持 null，页面上显示占位符（不再编一个假名次）。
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
    // 三条路都失败：保留 MY_RANK_MOCK
  }
}

/**
 * 三档各取一次，按 LP 合并成一张总榜并按 LP 降序。
 * 每档接口上限 200 条，所以总榜最多 600 人。
 */
async function fetchApexLadder(queueType: string): Promise<ApexStanding[]> {
  const results = await Promise.allSettled(APEX_TIERS.map((tier) => getApexLeague(queueType, tier)))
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
 * 合并后的榜单上万条，一次性把 puuid 全丢给批量接口会被拒（实测 200 个以内没问题），
 * 而且用户翻页时才需要新的名字，所以按页懒解析。解析完 profileCache 变化 → rows 自动重算。
 */
async function resolveVisibleProfiles(): Promise<void> {
  const puuids = [
    ...new Set([...rows.value.slice(0, 3), ...visibleRows.value].map((row) => row.puuid))
  ]
  await resolveProfiles(puuids)
}

async function loadLadder(): Promise<void> {
  const queueType = QUEUE_TYPES[String(queue.value)] ?? null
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

const queueType = computed(() => QUEUE_TYPES[String(queue.value)] ?? null)

/** 该队列有没有天梯：以 challenger-ladders-enabled 为准，拿不到就按 QUEUE_TYPES 判断 */
const hasLadder = computed(() => {
  if (!queueType.value) return false
  if (!ladderQueues.value) return true
  return ladderQueues.value.includes(queueType.value)
})

const totalPages = computed(() => Math.max(1, Math.ceil(rows.value.length / PAGE_SIZE)))

const visibleRows = computed<LadderEntry[]>(() =>
  rows.value.slice((page.value - 1) * PAGE_SIZE, page.value * PAGE_SIZE)
)

/** 领奖台顺序照设计稿：2 / 1 / 3 */
const podium = computed<LadderEntry[]>(() => {
  const top = rows.value.slice(0, 3)
  return [top[1], top[0], top[2]].filter((entry): entry is LadderEntry => Boolean(entry))
})

/** 页码滑动窗口：始终 3 个按钮（榜单只有 1 页时就 1 个） */
const pageButtons = computed<number[]>(() => {
  const total = totalPages.value
  const start = Math.min(Math.max(1, page.value - 1), Math.max(1, total - (PAGE_BUTTONS - 1)))
  return Array.from({ length: Math.min(PAGE_BUTTONS, total) }, (_, index) => start + index)
})

const showEmpty = computed(() => !hasLadder.value || (!loading.value && rows.value.length === 0))
const emptyText = computed(() => (hasLadder.value ? EMPTY_LOAD_FAILED : EMPTY_NO_LADDER))

const myRankDisplay = computed<{ rank: number | null; percentile: string }>(() => ({
  rank: myRank.value?.rank ?? null,
  percentile: myRank.value?.percentile ?? '—'
}))

const platformName = computed(() => configStore.platformName.value || '未知大区')

/** 当前选中队列对应的真实排位数据（大乱斗没有排位，取不到） */
const myEntry = computed<HighestRankedEntry | null>(() => {
  if (queue.value === 'solo') return summoner.solo
  if (queue.value === 'flex') return summoner.flex
  return null
})

const myInfoText = computed(() => {
  const entry = myEntry.value
  if (!entry || entry.isProvisional || !entry.tier) return '未定级'
  return `${rankLabel(entry.tier, entry.division)} · ${entry.leaguePoints} LP`
})

const myWinRate = computed(() => {
  const entry = myEntry.value
  if (!entry) return '—'
  return `${winRate(entry.wins, entry.losses)}%`
})

interface RankGoal {
  /** 下一目标段位，如「钻石 I」 */
  label: string
  /** 还差多少 LP；大师以上没有 100 LP 阈值，取不到就为 null */
  needed: number | null
}

const myGoal = computed<RankGoal | null>(() => {
  const entry = myEntry.value
  if (!entry || entry.isProvisional || !entry.tier) return null
  const tier = entry.tier.toUpperCase()
  const needed = Math.max(0, 100 - entry.leaguePoints)
  if (tier === 'MASTER') return { label: '宗师', needed: null }
  if (tier === 'GRANDMASTER') return { label: '王者', needed: null }
  if (tier === 'CHALLENGER') return null
  const tierIndex = TIER_LADDER.indexOf(tier)
  if (tierIndex < 0) return null
  const divisionIndex = DIVISION_LADDER.indexOf((entry.division ?? '').toUpperCase())
  if (divisionIndex >= 0 && divisionIndex < DIVISION_LADDER.length - 1) {
    return { label: rankLabel(tier, DIVISION_LADDER[divisionIndex + 1]), needed }
  }
  const nextTier = TIER_LADDER[tierIndex + 1]
  return { label: nextTier ? rankLabel(nextTier, 'IV') : '大师', needed }
})

const myGoalFill = computed(() => {
  const goal = myGoal.value
  if (!goal) return 0
  // 大师以上没有 100 LP 阈值，用满格表示已经越过可量化的小段天梯
  if (goal.needed === null) return 100
  return Math.min(100, Math.max(0, myEntry.value?.leaguePoints ?? 0))
})

watch(queue, () => {
  page.value = 1
  void loadLadder()
})

// 翻页时补当前页的名字（名字是按页懒解析的）
watch(page, () => {
  void resolveVisibleProfiles()
})

watch(totalPages, (total) => {
  if (page.value > total) page.value = total
})

// 页面会在自动连接完成之前就 mount（这时 appPort 还是 null，请求必然失败），
// 所以天梯与「我的排名」都等连上之后再拉；客户端重启后重新连上也会再跑一次
useConnectedEffect(async () => {
  await summoner.load()
  // 头像走 DDragon，需要版本号；直接进这一页时 gameStore.version 还是空的（只有走过战绩/英雄页才会被填）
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

/* ---------------- 未连接态（设计稿 D6h8C） ---------------- */

/**
 * LCU 未连接时整页只显示状态卡：榜单、我的排名、段位分布都要连上客户端才有值。
 * `checking`（正在发现客户端）走加载态，避免刚启动就报「未检测到客户端」。
 */
const { connected, checking, error, reconnect, pickInstallPath } = useConnection()

/** StatusCard 抛出的动作 key：reconnect / pick-path（其余 key 本页没有） */
async function onStatusAction(key: string): Promise<void> {
  if (key === 'reconnect') await reconnect()
  if (key === 'pick-path') await pickInstallPath()
}
</script>

<template>
  <div class="page" :class="{ 'page--status': !connected }">
    <!-- 未连接态（设计稿 D6h8C）：整页覆盖，下面的榜单与右栏不渲染 -->
    <StatusCard
      v-if="!connected"
      :state="checking ? 'loading' : 'disconnected'"
      :sub="error || undefined"
      @action="onStatusAction" />

    <template v-else>
      <div class="page__left">
        <!-- Podium：前三名（真实巅峰榜的前 3） -->
        <section v-if="podium.length" class="podium">
          <article
            v-for="entry in podium"
            :key="entry.puuid"
            class="podium__card"
            :class="{ 'podium__card--first': entry.rank === 1 }">
            <span class="podium__medal">{{ entry.rank }}</span>
            <Avatar
              :size="entry.rank === 1 ? 68 : 56"
              :radius="entry.rank === 1 ? 20 : 16"
              :initial="entry.initial"
              :color="entry.color"
              :src="entry.iconSrc"
              :alt="entry.name" />
            <span class="podium__name">{{ entry.name }}</span>
            <Chip
              class="podium__tier"
              icon="gem"
              :text="tierLabelOf(entry)"
              :style="{ color: tierColor(entry.tier) }" />
            <div class="podium__lp">
              <span class="podium__lp-value">{{ groupNumber(entry.lp) }}</span>
              <span class="podium__lp-unit">LP</span>
            </div>
            <div class="podium__meta">
              <span class="podium__wr">{{ entry.winRate }}% 胜率</span>
              <span class="podium__sep" />
              <span class="podium__games">{{ groupNumber(entry.games) }} 场</span>
            </div>
          </article>
        </section>

        <!-- 队列筛选：设计稿在顶栏，顶栏由 layout 统一提供，这里落在内容区 -->
        <SectionHeader title="巅峰榜单">
          <Segmented v-model="queue" :options="QUEUES" />
        </SectionHeader>

        <!-- Leaderboard -->
        <section class="board">
          <header class="board__head">
            <span class="board__th board__th--rank">排名</span>
            <span class="board__th board__th--name">召唤师</span>
            <span class="board__th board__th--tier">段位</span>
            <span class="board__th board__th--lp">LP</span>
            <span class="board__th board__th--wr">胜率</span>
            <span class="board__th board__th--games">场次</span>
            <span class="board__th board__th--spark">趋势</span>
          </header>

          <!-- 设计稿（当前版）「已知问题 1」：行区 clip + 3px 滚动条，最后一行不再被切 -->
          <div class="board__rows">
            <div v-for="row in visibleRows" :key="row.puuid" class="board__row">
              <span class="board__rank">{{ row.rank }}</span>
              <div class="board__summoner">
                <Avatar
                  :size="36"
                  :radius="11"
                  :initial="row.initial"
                  :color="row.color"
                  :src="row.iconSrc"
                  :alt="row.name" />
                <div class="board__names">
                  <span class="board__name">{{ row.name }}</span>
                  <span class="board__tag">{{ row.tag }}</span>
                </div>
              </div>
              <div class="board__tier" :style="{ color: tierColor(row.tier) }">
                <AppIcon name="gem" :size="13" />
                <span class="board__tier-text">{{ tierLabelOf(row) }}</span>
              </div>
              <span class="board__lp">{{ groupNumber(row.lp) }}</span>
              <span class="board__wr">{{ row.winRate }}%</span>
              <span class="board__games">{{ groupNumber(row.games) }}</span>
              <div class="board__spark">
                <span
                  v-for="(bar, index) in row.spark"
                  :key="index"
                  class="board__bar"
                  :style="{ height: `${bar}px`, opacity: SPARK_OPACITY[index] }" />
              </div>
            </div>
          </div>

          <!-- 空状态：该队列没有天梯（大乱斗）/ 榜单没拉到 -->
          <div v-if="showEmpty" class="board__empty">
            <AppIcon name="bar-chart-3" :size="18" />
            <span>{{ emptyText }}</span>
          </div>

          <span v-if="!showEmpty" class="board__grow" />

          <footer v-if="rows.length" class="board__foot">
            <span class="board__info">
              榜单数据 · 王者 / 宗师 / 大师 按 LP 合并 · 共
              {{ groupNumber(rows.length) }} 人 · 客户端实时
            </span>
            <span class="board__grow" />
            <button
              class="board__pager board__pager--icon"
              type="button"
              :disabled="page <= 1"
              @click="page = Math.max(1, page - 1)">
              <AppIcon name="chevron-left" :size="15" />
            </button>
            <button
              v-for="index in pageButtons"
              :key="index"
              class="board__pager"
              :class="{ 'board__pager--active': index === page }"
              type="button"
              @click="page = index">
              {{ index }}
            </button>
            <button
              class="board__pager board__pager--icon"
              type="button"
              :disabled="page >= totalPages"
              @click="page = Math.min(totalPages, page + 1)">
              <AppIcon name="chevron-right" :size="15" />
            </button>
          </footer>
        </section>
      </div>

      <!-- RightRail -->
      <aside class="page__rail">
        <!-- MyRank：段位 / LP / 胜率 / 名次走真实数据 -->
        <section class="myrank">
          <div class="myrank__head">
            <span class="myrank__title">我的排名</span>
            <span class="myrank__grow" />
            <span class="myrank__scope">{{ platformName }}</span>
          </div>
          <div class="myrank__rank">
            <span class="myrank__hash">#</span>
            <span class="myrank__num">
              {{ myRankDisplay.rank === null ? '—' : groupNumber(myRankDisplay.rank) }}
            </span>
            <span class="myrank__grow" />
            <span class="myrank__pct">{{ myRankDisplay.percentile }}</span>
          </div>
          <div class="myrank__info">
            <AppIcon name="gem" :size="14" class="myrank__gem" />
            <span class="myrank__tier">{{ myInfoText }}</span>
            <span class="myrank__grow" />
            <span class="myrank__wr">{{ myWinRate }}</span>
          </div>
          <div v-if="myGoal" class="myrank__goal">
            <div class="myrank__goal-labels">
              <span class="myrank__goal-l">距离{{ myGoal.label }}</span>
              <span class="myrank__grow" />
              <span v-if="myGoal.needed !== null" class="myrank__goal-r">
                还需 {{ myGoal.needed }} LP
              </span>
            </div>
            <div class="myrank__track">
              <div class="myrank__fill" :style="{ width: `${myGoalFill}%` }" />
            </div>
          </div>
        </section>

        <!-- TierDistribution：好友段位分布（全服分布没有接口，见 tierDistribution 注释） -->
        <section class="dist">
          <div class="dist__head">
            <span class="dist__title">段位分布</span>
            <span class="dist__grow" />
            <span class="dist__sub">好友占比</span>
          </div>
          <div v-for="row in tierDistribution" :key="row.tier" class="dist__row">
            <span class="dist__tier">{{ row.tier }}</span>
            <span class="dist__bar">
              <span
                class="dist__fill"
                :style="{ width: `${row.width}px`, background: row.color }" />
            </span>
            <span class="dist__grow" />
            <span class="dist__pct">{{ row.percent }}</span>
          </div>
          <p v-if="!tierDistribution.length" class="dist__empty">暂无好友段位数据</p>
        </section>
      </aside>
    </template>
  </div>
</template>

<style scoped>
/* 对应设计稿 Content: gap 20 */
.page {
  flex: 1;
  display: flex;
  gap: 20px;
  min-width: 0;
}
/* 未连接态（设计稿 D6h8C）：整页只剩一张状态卡，撑满内容区宽度 */
.page--status {
  flex-direction: column;
  gap: 16px;
}
.page__left {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.page__rail {
  flex: none;
  width: 280px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

/* ---------- Podium ---------- */
.podium {
  display: flex;
  align-items: flex-end;
  gap: 16px;
}
.podium__card {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 18px;
  border-radius: var(--r-xl);
  background: var(--glass);
  border: 1px solid var(--border);
}
.podium__card--first {
  gap: 12px;
  padding: 24px;
  border-color: var(--blade-gold);
}
.podium__medal {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: var(--bg-hover);
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  font-weight: 700;
  color: var(--text-secondary);
}
.podium__card--first .podium__medal {
  width: 34px;
  height: 34px;
  background: var(--blade-gold);
  color: var(--bg-app);
  font-size: var(--fs-base);
}
.podium__name {
  font-family: var(--font-cn);
  font-size: var(--fs-sm);
  font-weight: 700;
  color: var(--text-primary);
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.podium__card--first .podium__name {
  font-size: var(--fs-base);
}
.podium__tier :deep(.chip__text) {
  font-weight: 600;
}
.podium__lp {
  display: flex;
  align-items: flex-end;
  gap: 4px;
}
.podium__lp-value {
  font-family: var(--font-body);
  font-size: var(--fs-xl);
  font-weight: 700;
  color: var(--text-primary);
}
.podium__card--first .podium__lp-value {
  font-size: var(--fs-xl);
  color: var(--blade-gold);
}
.podium__lp-unit {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.podium__meta {
  display: flex;
  align-items: center;
  gap: 8px;
}
.podium__wr {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--win);
}
.podium__sep {
  width: 1px;
  height: 10px;
  background: var(--border);
}
.podium__games {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

/* ---------- Leaderboard ---------- */
/* 设计稿 Leaderboard 是 fill_container + 内部 Grow：有富余高度时撑满，不够时按内容高度（不裁切） */
.board {
  flex: 1 0 auto;
  display: flex;
  flex-direction: column;
  border-radius: var(--r-xl);
  background: var(--glass);
  border: 1px solid var(--border);
  overflow: hidden;
}
/* 行区：clip + 3px 滚动条（设计稿「已知问题 1」的建议做法） */
.board__rows {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--text-muted) var(--bg-panel);
}
.board__rows::-webkit-scrollbar {
  width: 3px;
}
.board__rows::-webkit-scrollbar-track {
  background: var(--bg-panel);
  border-radius: 2px;
}
.board__rows::-webkit-scrollbar-thumb {
  background: var(--text-muted);
  border-radius: 2px;
}
.board__head {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 13px 20px;
  background: var(--bg-elevated);
  border-bottom: 1px solid var(--border);
}
.board__th {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-muted);
}
.board__row {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 8px 20px;
  border-bottom: 1px solid var(--border);
}
.board__th--rank,
.board__rank {
  flex: none;
  width: 56px;
  text-align: center;
}
.board__th--name,
.board__summoner {
  flex: 1;
  min-width: 0;
}
.board__th--tier,
.board__tier {
  flex: none;
  width: 110px;
}
.board__th--lp,
.board__lp {
  flex: none;
  width: 96px;
  text-align: right;
}
.board__th--wr,
.board__wr {
  flex: none;
  width: 84px;
  text-align: right;
}
.board__th--games,
.board__games {
  flex: none;
  width: 88px;
  text-align: right;
}
.board__th--spark,
.board__spark {
  flex: none;
  width: 90px;
}
.board__th--spark {
  text-align: right;
}
.board__rank {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-muted);
}
.board__summoner {
  display: flex;
  align-items: center;
  gap: 12px;
}
.board__names {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.board__name {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.board__tag {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.board__tier {
  display: flex;
  align-items: center;
  gap: 7px;
}
.board__tier-text {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 500;
  white-space: nowrap;
}
.board__lp {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-primary);
}
.board__wr {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--win);
}
.board__games {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
}
.board__spark {
  height: 24px;
  display: flex;
  align-items: flex-end;
  justify-content: flex-end;
  gap: 4px;
}
.board__bar {
  width: 6px;
  border-radius: 2px;
  background: var(--blade);
}
/* 空状态：LCU 没有该队列的天梯（大乱斗）/ 榜单没拉到。设计稿没有这一块，沿用弱化文字 */
.board__empty {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 40px 20px;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.board__grow {
  flex: 1;
}
/* 设计稿 TableFoot 没有 gap：翻页按钮是紧贴的一组 */
.board__foot {
  display: flex;
  align-items: center;
  padding: 13px 20px;
  background: var(--bg-elevated);
  border-top: 1px solid var(--border);
}
.board__info {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.board__pager {
  flex: none;
  width: 30px;
  height: 30px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--r-sm);
  background: var(--bg-panel);
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-secondary);
}
.board__pager--icon {
  color: var(--text-muted);
}
.board__pager:disabled {
  cursor: default;
}
.board__pager--active {
  background: var(--blade);
  color: #fff;
}

/* ---------- MyRank ---------- */
.myrank {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 18px;
  border-radius: var(--r-xl);
  background: var(--glass);
  border: 1px solid var(--blade);
}
.myrank__head,
.myrank__rank,
.myrank__info,
.myrank__goal-labels {
  display: flex;
  align-items: center;
}
.myrank__rank {
  align-items: flex-end;
  gap: 6px;
}
.myrank__grow {
  flex: 1;
}
.myrank__title {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 700;
  color: var(--text-primary);
}
.myrank__scope {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.myrank__hash {
  font-family: var(--font-body);
  font-size: var(--fs-sm);
  font-weight: 700;
  color: var(--text-muted);
}
.myrank__num {
  font-family: var(--font-body);
  font-size: var(--fs-xl);
  font-weight: 700;
  color: var(--blade-strong);
}
.myrank__pct {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--blade-gold);
}
.myrank__info {
  gap: 8px;
  padding: 8px 10px;
  border-radius: var(--r-md);
  background: var(--bg-elevated);
}
.myrank__gem {
  color: var(--blade-strong);
}
.myrank__tier {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-primary);
}
.myrank__wr {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--win);
}
.myrank__goal {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.myrank__goal-l {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.myrank__goal-r {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--blade-strong);
}
.myrank__track {
  width: 100%;
  height: 6px;
  border-radius: 3px;
  background: var(--bg-hover);
  overflow: hidden;
}
.myrank__fill {
  height: 100%;
  border-radius: 3px;
  background: var(--blade);
}

/* ---------- TierDistribution ---------- */
.dist {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 18px;
  border-radius: var(--r-xl);
  background: var(--glass);
  border: 1px solid var(--border);
}
.dist__head,
.dist__row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.dist__grow {
  flex: 1;
}
.dist__title {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 700;
  color: var(--text-primary);
}
.dist__sub {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.dist__tier {
  flex: none;
  width: 44px;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
}
.dist__bar {
  flex: none;
  width: 138px;
  height: 6px;
  border-radius: 3px;
  background: var(--bg-hover);
  overflow: hidden;
}
.dist__fill {
  display: block;
  height: 100%;
  border-radius: 3px;
}
.dist__pct {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
}
.dist__empty {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
</style>

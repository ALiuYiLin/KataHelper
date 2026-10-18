<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import {
  getChampionMasteryScore,
  getChampionStats,
  getLocalChampionMastery,
  type ChampionStatsResult,
  type StatsLane,
  type StatsSort
} from '@renderer/api'
import { getChampionInfo, getGameVersion } from '@renderer/api/ddragon'
import StatusCard from '@renderer/components/ui/StatusCard.vue'
import ChampionVersionBar from '@renderer/business/champions/ChampionVersionBar.vue'
import ChampionNotice from '@renderer/business/champions/ChampionNotice.vue'
import ChampionFilterBar from '@renderer/business/champions/ChampionFilterBar.vue'
import ChampionTierTable from '@renderer/business/champions/ChampionTierTable.vue'
import type { ChampionTableVm } from '@renderer/business/champions/ChampionTierTable.vue'
import type { SegmentOption } from '@renderer/components/ui/types'
import { useChampionStore } from '@renderer/store/champion'
import { useGameStore } from '@renderer/store/game'
import type { LolChampionMastery } from '@renderer/types/lcu'
import { getChampionIconUrl } from '@renderer/utils'
import { useConnectedEffect, useConnection } from '@renderer/utils/connection'
import { groupNumber } from '@renderer/utils/format'

/** DDragon 英雄条目（championStore.champions 推断出来是 {}，这里收窄成用得到的字段） */
interface ChampionEntry {
  key?: string
  name?: string
  title?: string
  tags?: string[]
}

interface ChampionData {
  data: Record<string, ChampionEntry>
}

type RoleKey = 'top' | 'jungle' | 'mid' | 'bot' | 'support'

/** 统计列（真实数据，来自国服官方 101.qq.com） */
interface StatColumns {
  tier: string
  winRate: string
  /** 胜率涨跌：需要本地历史，没有时为 null，UI 显示占位符 */
  delta: string | null
  deltaWin: boolean
  pickRate: string
  banRate: string
  /** 名次变化（接口原生字段） */
  rankChangeText: string
  rankChangeUp: boolean | null
  /** 近 7 日胜率柱高（px）；历史不足时为空 */
  spark: number[]
}

/** 我的熟练度徽标（真实数据，来自 LCU 的 champion-mastery） */
interface MasteryBadge {
  /** 熟练度等级 */
  level: number
  /** 熟练度点数，已千分位格式化 */
  points: string
}

/** 表格行：英雄身份来自 DDragon；统计列来自国服官方 101.qq.com；熟练度来自 LCU */
interface TierRow extends StatColumns {
  key: string
  rank: number
  name: string
  title: string
  initial: string
  icon?: string
  roleKey: RoleKey
  roleLabel: string
  mastery?: MasteryBadge
}

interface SummaryMetric {
  label: string
  value: string
  muted?: boolean
}

const championStore = useChampionStore()
const gameStore = useGameStore()

const role = ref<string | number>('all')
const page = ref(1)

/** 设计稿 RoleTabs 的六个位置 */
const ROLE_FILTERS: SegmentOption[] = [
  { label: '全部', value: 'all' },
  { label: '上单', value: 'top' },
  { label: '打野', value: 'jungle' },
  { label: '中路', value: 'mid' },
  { label: '下路', value: 'bot' },
  { label: '辅助', value: 'support' }
]

const ROLE_LABELS: Record<RoleKey, string> = {
  top: '上单',
  jungle: '打野',
  mid: '中路',
  bot: '下路',
  support: '辅助'
}

/** DDragon tags -> 位置：第 9 名之后的位置列用真实标签推出来 */
const TAG_ROLES: { tag: string; role: RoleKey }[] = [
  { tag: 'Support', role: 'support' },
  { tag: 'Marksman', role: 'bot' },
  { tag: 'Mage', role: 'mid' },
  { tag: 'Assassin', role: 'mid' },
  { tag: 'Fighter', role: 'top' },
  { tag: 'Tank', role: 'top' }
]

/* ---------------- 国服官方统计（101.qq.com，真实数据） ---------------- */

/**
 * 位置筛选 → 101 接口的 lane 取值。
 * 注意接口用的是 `middle` / `bottom`，不是页面上的 mid / bot。
 */
const LANE_BY_ROLE: Record<string, StatsLane> = {
  all: 'all',
  top: 'top',
  jungle: 'jungle',
  mid: 'middle',
  bot: 'bottom',
  support: 'support'
}

/** 接口的位置名 → 页面位置 key */
const ROLE_BY_LANE: Record<string, RoleKey> = {
  top: 'top',
  jungle: 'jungle',
  middle: 'mid',
  bottom: 'bot',
  support: 'support'
}

/** 101 的四个榜＝同一批英雄按不同指标排序，所以「排序」直接换榜 */
const SORT_OPTIONS: { label: string; value: StatsSort }[] = [
  { label: '胜率', value: 'win' },
  { label: '登场率', value: 'pick' },
  { label: '禁用率', value: 'ban' },
  { label: '梯队', value: 'tier' }
]

const sort = ref<StatsSort>('win')
const sortOpen = ref(false)
const stats = ref<ChampionStatsResult | null>(null)
const statsLoading = ref(false)
const statsError = ref('')

/** 拉国服统计；force 用于「刷新」按钮（忽略缓存） */
async function loadStats(force = false): Promise<void> {
  statsLoading.value = true
  statsError.value = ''
  try {
    const result = await getChampionStats({
      lane: LANE_BY_ROLE[String(role.value)] ?? 'all',
      sort: sort.value,
      force
    })
    if (!result.ok) {
      statsError.value = result.error ?? '国服统计接口暂时不可用'
      return
    }
    stats.value = result
  } catch (error) {
    statsError.value = (error as Error).message
  } finally {
    statsLoading.value = false
  }
}

const sortLabel = computed(
  () => SORT_OPTIONS.find((option) => option.value === sort.value)?.label ?? '胜率'
)

function pickSort(value: StatsSort): void {
  sort.value = value
  sortOpen.value = false
}

/** 设计稿：每页 8 行、页脚显示 3 个页码 */
const PAGE_SIZE = 8
const PAGE_BUTTONS = 3

const champions = computed<Record<string, ChampionEntry>>(
  () => (championStore.champions ?? {}) as Record<string, ChampionEntry>
)

/* ---------------- 我的熟练度（真实数据） ---------------- */

/**
 * LCU：GET /lol-champion-mastery/v1/local-player/champion-mastery（实测 170 条）
 * key 是数字 championId，和 DDragon 条目的 `key` 对齐。
 */
const masteryByChampionId = ref<Record<number, LolChampionMastery>>({})
/** LCU：GET /lol-champion-mastery/v1/local-player/champion-mastery-score（实测返回数字，如 863） */
const masteryScore = ref<number | null>(null)

/** 拿不到就留空（未连接客户端），不要假装有数据 */
async function loadMastery(): Promise<void> {
  const [list, score] = await Promise.allSettled([
    getLocalChampionMastery(),
    getChampionMasteryScore()
  ])
  if (list.status === 'fulfilled') {
    const map: Record<number, LolChampionMastery> = {}
    for (const item of list.value ?? []) {
      if (typeof item?.championId === 'number') map[item.championId] = item
    }
    masteryByChampionId.value = map
  }
  if (score.status === 'fulfilled' && typeof score.value === 'number') {
    masteryScore.value = score.value
  }
}

/** 按 DDragon 条目的数字 key 取熟练度 */
function masteryOf(entry?: ChampionEntry): MasteryBadge | undefined {
  const numeric = entry?.key === undefined ? Number.NaN : Number(entry.key)
  if (Number.isNaN(numeric)) return undefined
  const hit = masteryByChampionId.value[numeric]
  if (!hit) return undefined
  return { level: hit.championLevel, points: groupNumber(Math.round(hit.championPoints ?? 0)) }
}

/** champions 为空 / 版本号缺失时 getChampionIconUrl 会拼出 undefined.png，这里统一兜成 undefined */
function championIcon(entry?: ChampionEntry): string | undefined {
  const numeric = entry?.key === undefined ? Number.NaN : Number(entry.key)
  if (!gameStore.version || Number.isNaN(numeric)) return undefined
  const url = getChampionIconUrl(numeric)
  return url.includes('undefined') ? undefined : url
}

/** DDragon 的 key 是数字字符串；101 给的 championId 是数字，这里建个数字索引 */
const entryByChampionId = computed<Record<number, ChampionEntry>>(() => {
  const out: Record<number, ChampionEntry> = {}
  for (const entry of Object.values(champions.value)) {
    const numeric = Number(entry.key)
    if (Number.isFinite(numeric)) out[numeric] = entry
  }
  return out
})

function entryOf(championId: number): ChampionEntry | undefined {
  return entryByChampionId.value[championId]
}

function roleOf(tags?: string[]): { roleKey: RoleKey; roleLabel: string } {
  const hit = TAG_ROLES.find((item) => (tags ?? []).includes(item.tag))
  const roleKey = hit?.role ?? 'mid'
  return { roleKey, roleLabel: ROLE_LABELS[roleKey] }
}

/** 位置：优先用接口给的常见位置，兜底才用 DDragon 的 tags */
function roleOfChampion(
  championId: number,
  lane: StatsLane,
  entry?: ChampionEntry
): { roleKey: RoleKey; roleLabel: string } {
  const laneName = lane !== 'all' ? lane : stats.value?.lanes?.[championId]?.[0]
  const roleKey = laneName ? ROLE_BY_LANE[laneName] : undefined
  if (roleKey) return { roleKey, roleLabel: ROLE_LABELS[roleKey] }
  return roleOf(entry?.tags)
}

function formatPercent(value: number): string {
  return `${value.toFixed(1)}%`
}

function formatDelta(delta: number): string {
  return `${delta >= 0 ? '+' : ''}${delta.toFixed(1)}%`
}

/** 胜率序列 → 柱高（px）：按行内极值归一化，只表达相对高低 */
function sparkHeights(history: number[]): number[] {
  if (history.length < 2) return []
  const min = Math.min(...history)
  const max = Math.max(...history)
  const span = max - min || 1
  return history.map((value) => Math.round(7 + ((value - min) / span) * 15))
}

/** 名次变化文案（接口原生字段） */
function rankChange(change: number): string {
  if (!change) return '—'
  return `${change > 0 ? '↑' : '↓'}${Math.abs(change)}`
}

/**
 * 梯队表：整张表就是 101 的榜（接口已按所选指标排好序）。
 * 英雄身份 / 图标来自 DDragon，位置来自 jade_hero_lane，熟练度来自 LCU。
 */
const tierRows = computed<TierRow[]>(() => {
  const lane = (stats.value?.lane ?? 'all') as StatsLane
  return (stats.value?.champions ?? []).map((row, index) => {
    const entry = entryOf(row.championId)
    const name = entry?.name ?? `英雄 ${row.championId}`
    const delta = row.winRateDelta
    return {
      key: String(row.championId),
      rank: row.rank || index + 1,
      name,
      title: entry?.title ?? '',
      initial: name.slice(0, 1),
      icon: championIcon(entry),
      ...roleOfChampion(row.championId, lane, entry),
      tier: row.tier || '—',
      winRate: formatPercent(row.winRate),
      delta: delta === null ? null : formatDelta(delta),
      deltaWin: (delta ?? 0) >= 0,
      pickRate: formatPercent(row.pickRate),
      banRate: formatPercent(row.banRate),
      rankChangeText: rankChange(row.rankChange),
      rankChangeUp: row.rankChange === 0 ? null : row.rankChange > 0,
      spark: sparkHeights(row.winRateHistory),
      mastery: masteryOf(entry)
    }
  })
})

/**
 * 搜索框（设计稿 FilterBar 里的「搜索英雄名称」）：按英雄名/称号做前端过滤。
 * 位置筛选由接口的 lane 参数完成，这里只做名字搜索 + 二次过滤。
 */
const query = ref('')

/** 位置筛选由接口的 lane 参数完成，这里只叠加搜索词 */
const filteredRows = computed<TierRow[]>(() => {
  const keyword = query.value.trim().toLowerCase()
  if (!keyword) return tierRows.value
  return tierRows.value.filter(
    (row) =>
      row.name.toLowerCase().includes(keyword) ||
      row.title.toLowerCase().includes(keyword) ||
      row.key === keyword
  )
})

const pageCount = computed(() => Math.max(1, Math.ceil(filteredRows.value.length / PAGE_SIZE)))

/** 设计稿固定显示 3 个页码，翻到后面时窗口跟着滑 */
const visiblePages = computed<number[]>(() => {
  const count = Math.min(PAGE_BUTTONS, pageCount.value)
  const start = Math.min(Math.max(1, page.value - 1), Math.max(1, pageCount.value - count + 1))
  return Array.from({ length: count }, (_, index) => start + index)
})

const pageRows = computed<TierRow[]>(() => {
  const from = (page.value - 1) * PAGE_SIZE
  return filteredRows.value.slice(from, from + PAGE_SIZE)
})

/** 页脚文案：设计稿「共 168 位英雄 · 当前显示第 1 - 8 位」 */
const rangeText = computed(() => {
  const total = filteredRows.value.length
  const from = (page.value - 1) * PAGE_SIZE + 1
  const to = Math.min(total, page.value * PAGE_SIZE)
  return `共 ${groupNumber(total)} 位英雄 · 当前显示第 ${from} - ${to} 位`
})

/** 版本号：DDragon / LCU 都没拿到时显示占位符 */
const versionText = computed(() => gameStore.version || '—')

/** 真实：LCU champion-mastery-score；拿不到（未连接客户端）时显示占位符 */
const masteryScoreText = computed(() =>
  masteryScore.value === null ? '--' : groupNumber(masteryScore.value)
)

/** 数据日期：接口的 dtstatdate（形如 20261013）→ 2026-10-13 */
const statDateText = computed(() => {
  const date = stats.value?.statDate ?? ''
  if (date.length !== 8) return '—'
  return `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}`
})

/**
 * 四个指标全是真数据：
 * 数据日期（接口）、上榜英雄（接口返回行数）、本地历史天数（决定涨跌/走势能否显示）、我的总熟练度（LCU）。
 * 设计稿里的「分析对局」「平均对局时长」没有任何数据来源，直接去掉，而不是编一个数。
 */
const summaryMetrics = computed<SummaryMetric[]>(() => [
  { label: '数据日期', value: statDateText.value, muted: !stats.value },
  {
    label: '上榜英雄',
    value: stats.value ? groupNumber(stats.value.champions.length) : '—',
    muted: !stats.value
  },
  {
    label: '本地历史',
    value: stats.value ? `${stats.value.historyDays} 天` : '—',
    muted: true
  },
  {
    label: '我的总熟练度',
    value: masteryScoreText.value,
    muted: masteryScore.value === null
  }
])

function goPage(next: number): void {
  page.value = Math.min(Math.max(1, next), pageCount.value)
}

// 位置与排序都是接口参数，变了就重新取（命中缓存时不会重复打接口）
watch([role, sort], () => {
  page.value = 1
  void loadStats()
})

onMounted(async () => {
  // 国服统计是主进程的网络请求，跟 LCU 没关系，进页面就拉
  void loadStats()
  // 熟练度需要 LCU，交给下面的 useConnectedEffect（等自动连接就绪再拉）
  if (Object.keys(champions.value).length) return
  // 没走过 /connect 就进这个页面时补一次 DDragon 英雄名单，失败就用数字 id 兜底
  try {
    if (!gameStore.version) {
      const versions = await getGameVersion<string[]>()
      gameStore.version = versions[0] ?? ''
    }
    const info = await getChampionInfo<ChampionData>()
    championStore.champions = info.data
  } catch {
    // 未连接客户端 / 无网络：英雄名退化成「英雄 <id>」，头像留空
  }
})

/* ---------------- 未连接态（设计稿 D6h8C） ---------------- */

const { connected, checking, error, reconnect, pickInstallPath } = useConnection()

/**
 * 国服统计不依赖 LCU，所以只有「没连客户端 **且** 统计也没拿到」时才整页显示状态卡；
 * 只要能拿到统计就照常出表格，未连接只在摘要里体现（熟练度不可用）。
 */
const showStatusCard = computed(() => !connected && !stats.value?.champions.length)

// 熟练度只能在连上之后拉：页面会在自动连接完成之前就 mount，
// 这时候 appPort 还是 null，直接请求必然失败（见 utils/connection.ts）
useConnectedEffect(loadMastery)

/** StatusCard 抛出的动作 key：reconnect / pick-path（其余 key 本页没有） */
/* ---------------- 抽到 business/champions/ 的表格视图模型 ---------------- */

const tableVm = computed<ChampionTableVm>(() => ({
  rows: pageRows.value.map((row) => ({
    key: row.key,
    rank: row.rank,
    name: row.name,
    title: row.title,
    initial: row.initial,
    icon: row.icon,
    roleKey: row.roleKey,
    roleLabel: row.roleLabel,
    tier: row.tier,
    winRate: row.winRate,
    delta: row.delta,
    deltaWin: row.deltaWin,
    pickRate: row.pickRate,
    banRate: row.banRate,
    rankChangeText: row.rankChangeText,
    rankChangeUp: row.rankChangeUp,
    spark: row.spark,
    mastery: row.mastery ? { level: row.mastery.level, points: row.mastery.points } : undefined
  })),
  page: page.value,
  visiblePages: visiblePages.value,
  rangeText: rangeText.value,
  loading: statsLoading.value,
  error: statsError.value
}))

async function onStatusAction(key: string): Promise<void> {
  if (key === 'reconnect') await reconnect()
  if (key === 'pick-path') await pickInstallPath()
}
</script>

<template>
  <div class="page" :class="{ 'page--status': showStatusCard }">
    <!-- 未连接且统计也拿不到（设计稿 D6h8C）：整页状态卡 -->
    <StatusCard
      v-if="showStatusCard"
      :state="checking ? 'loading' : 'disconnected'"
      :sub="error || undefined"
      @action="onStatusAction" />

    <template v-else>
      <!-- VersionSummary -->
      <ChampionVersionBar :version-text="versionText" :metrics="summaryMetrics" />

      <!-- 统计加载 / 失败提示（数据来自国服官方接口，可能偶尔不可用） -->
      <ChampionNotice :error="statsError" :loading="statsLoading" @retry="loadStats(true)" />

      <!-- FilterBar -->
      <ChampionFilterBar
        v-model:query="query"
        v-model:role="role"
        :role-filters="ROLE_FILTERS"
        :sort-options="SORT_OPTIONS"
        :sort="sort"
        :sort-label="sortLabel"
        :sort-open="sortOpen"
        :stat-date-text="statDateText"
        :has-query="Boolean(query)"
        @toggle-sort="sortOpen = !sortOpen"
        @pick-sort="pickSort"
        @clear-query="query = ''" />

      <!-- TierTable -->
      <ChampionTierTable :vm="tableVm" @go-page="goPage" />
    </template>
  </div>
</template>

<style scoped src="./champions.css"></style>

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
import AppIcon from '@renderer/components/AppIcon.vue'
import Avatar from '@renderer/components/ui/Avatar.vue'
import IconButton from '@renderer/components/ui/IconButton.vue'
import Segmented from '@renderer/components/ui/Segmented.vue'
import StatusCard from '@renderer/components/ui/StatusCard.vue'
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
      <section class="version">
        <div class="version__badge">
          <span class="version__badge-label">当前版本</span>
          <span class="version__badge-value">{{ versionText }}</span>
        </div>
        <template v-for="(metric, index) in summaryMetrics" :key="metric.label">
          <span v-if="index" class="version__sep" />
          <div class="version__metric">
            <span class="version__metric-label">{{ metric.label }}</span>
            <span
              class="version__metric-value"
              :class="{ 'version__metric-value--muted': metric.muted }">
              {{ metric.value }}
            </span>
          </div>
        </template>
      </section>

      <!-- 统计加载 / 失败提示（数据来自国服官方接口，可能偶尔不可用） -->
      <div v-if="statsError || statsLoading" class="notice">
        <AppIcon :name="statsError ? 'ban' : 'refresh-cw'" :size="14" />
        <span class="notice__text">
          {{ statsError ? `国服统计接口不可用：${statsError}` : '正在读取国服统计…' }}
        </span>
        <span class="notice__spacer" />
        <button v-if="statsError" class="notice__action" type="button" @click="loadStats(true)">
          重试
        </button>
      </div>

      <!-- FilterBar -->
      <div class="filters">
        <label class="search">
          <AppIcon name="search" :size="14" class="search__icon" />
          <input v-model="query" class="search__input" type="search" placeholder="搜索英雄名称" />
          <button v-if="query" class="search__clear" type="button" title="清空" @click="query = ''">
            <AppIcon name="x" :size="12" />
          </button>
        </label>
        <div class="filters__roles">
          <Segmented v-model="role" :options="ROLE_FILTERS" />
        </div>
        <span class="filters__spacer" />

        <!-- 段位：国服这个接口只提供「全段位」一档，所以不做成可点，免得假装有筛选 -->
        <span class="filter-chip filter-chip--static" title="国服官方接口目前只提供全段位数据">
          <AppIcon name="shield" :size="14" />
          <span class="filter-chip__label">段位</span>
          <span class="filter-chip__value">全段位</span>
        </span>

        <!-- 排序：直接切换官方四个榜（真实生效） -->
        <div class="filter-select">
          <button class="filter-chip" type="button" @click="sortOpen = !sortOpen">
            <AppIcon name="arrow-down-wide-narrow" :size="14" />
            <span class="filter-chip__label">排序</span>
            <span class="filter-chip__value">{{ sortLabel }}</span>
            <AppIcon name="chevron-down" :size="13" />
          </button>
          <div v-if="sortOpen" class="filter-menu-backdrop" @click="sortOpen = false" />
          <div v-if="sortOpen" class="filter-menu">
            <button
              v-for="option in SORT_OPTIONS"
              :key="option.value"
              class="filter-menu__item"
              :class="{ 'filter-menu__item--active': option.value === sort }"
              type="button"
              @click="pickSort(option.value)">
              {{ option.label }}
            </button>
          </div>
        </div>

        <!-- 周期：官方数据是按天统计的快照，这里显示接口给的统计日期（T-1） -->
        <span class="filter-chip filter-chip--static" title="官方数据为每日快照（T-1）">
          <AppIcon name="calendar" :size="14" />
          <span class="filter-chip__label">数据日期</span>
          <span class="filter-chip__value">{{ statDateText }}</span>
        </span>
      </div>

      <!-- TierTable -->
      <section class="table">
        <header class="table__head">
          <span class="table__th col--rank col--center">排名</span>
          <span class="table__th col--champ">英雄</span>
          <span class="table__th col--role">位置</span>
          <span class="table__th col--tier col--center">梯队</span>
          <span class="table__th col--num col--right">胜率</span>
          <span class="table__th col--num col--right">登场率</span>
          <span class="table__th col--num col--right">禁用率</span>
          <span class="table__th col--games col--right" title="接口原生字段，正数表示名次上升">
            名次变化
          </span>
          <span class="table__th col--spark col--right">近 7 日</span>
        </header>

        <div class="table__body">
          <div v-for="row in pageRows" :key="row.key" class="tier-row">
            <div class="tier-row__rank col--rank">
              <span v-if="row.rank <= 3" class="rank-badge" :class="`rank-badge--${row.rank}`">
                {{ row.rank }}
              </span>
              <span v-else class="rank-text tnum">{{ row.rank }}</span>
            </div>

            <div class="tier-row__champ col--champ">
              <Avatar
                :size="38"
                :radius="11"
                :initial="row.initial"
                :src="row.icon"
                :alt="row.name" />
              <div class="tier-row__names">
                <span class="tier-row__name">{{ row.name }}</span>
                <span class="tier-row__title">{{ row.title }}</span>
              </div>
              <!-- 真实数据：LCU 熟练度（DDragon key 对齐 championId），不新增列，见下方 @container 说明 -->
              <span v-if="row.mastery" class="mastery">
                <span class="mastery__level">Lv.{{ row.mastery.level }}</span>
                <span class="mastery__points tnum">{{ row.mastery.points }}</span>
              </span>
            </div>

            <div class="tier-row__role col--role">
              <span class="role-chip" :class="`role-chip--${row.roleKey}`">
                {{ row.roleLabel }}
              </span>
            </div>

            <div class="tier-row__tier col--tier">
              <span class="tier-badge" :class="`tier-badge--${row.tier.toLowerCase()}`">
                {{ row.tier }}
              </span>
            </div>

            <div class="tier-row__num col--num">
              <span class="row-wr tnum">{{ row.winRate }}</span>
              <span
                v-if="row.delta"
                class="row-delta tnum"
                :class="row.deltaWin ? 'row-delta--win' : 'row-delta--loss'">
                {{ row.delta }}
              </span>
              <!-- 涨跌要本地至少两天的快照才算得出来，没有就如实显示占位符 -->
              <span v-else class="row-delta row-delta--muted" title="需要本地积累至少 2 天数据">
                —
              </span>
            </div>

            <div class="tier-row__num col--num">
              <span class="tnum">{{ row.pickRate }}</span>
            </div>
            <div class="tier-row__num col--num">
              <span class="tnum">{{ row.banRate }}</span>
            </div>
            <div class="tier-row__num col--games">
              <span
                class="tnum"
                :class="{
                  'row-delta--win': row.rankChangeUp === true,
                  'row-delta--loss': row.rankChangeUp === false
                }">
                {{ row.rankChangeText }}
              </span>
            </div>

            <div class="tier-row__spark col--spark">
              <span
                v-for="(bar, index) in row.spark"
                :key="index"
                class="spark-bar"
                :style="{ height: `${bar}px`, opacity: 0.35 + index * 0.13 }" />
              <span
                v-if="!row.spark.length"
                class="spark-empty"
                title="走势来自本地每日快照，需要几天数据">
                —
              </span>
            </div>
          </div>

          <p v-if="!pageRows.length && !statsLoading" class="table__empty">
            {{ statsError ? '统计接口暂时不可用，稍后再试' : '当前没有符合条件的英雄' }}
          </p>
        </div>

        <footer class="table__foot">
          <span class="table__info">{{ rangeText }}</span>
          <span class="table__spacer" />
          <IconButton icon="chevron-left" :size="30" :icon-size="15" @click="goPage(page - 1)" />
          <button
            v-for="item in visiblePages"
            :key="item"
            class="page-btn tnum"
            :class="{ 'page-btn--active': item === page }"
            type="button"
            @click="goPage(item)">
            {{ item }}
          </button>
          <IconButton icon="chevron-right" :size="30" :icon-size="15" @click="goPage(page + 1)" />
        </footer>
      </section>
    </template>
  </div>
</template>

<style scoped>
.page {
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  /* 设计稿 Content: gap 14 */
  gap: 14px;
}
/* 未连接态（设计稿 D6h8C）：整页只剩一张状态卡，撑满内容区宽度 */
.page--status {
  flex-direction: column;
  gap: 16px;
}

/* ---------- VersionSummary ---------- */
.version {
  flex: none;
  display: flex;
  align-items: center;
  gap: 20px;
  padding: 14px 20px;
  border-radius: 16px;
  background: var(--glass);
  border: 1px solid var(--border);
  backdrop-filter: blur(10px);
}
.version__badge {
  flex: none;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 14px;
  border-radius: 10px;
  background: var(--blade-gradient);
}
.version__badge-label {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: #fff;
  opacity: 0.85;
}
.version__badge-value {
  font-family: var(--font-body);
  font-size: var(--fs-sm);
  font-weight: 700;
  color: #fff;
}
.version__metric {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.version__metric-label {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.version__metric-value {
  font-family: var(--font-body);
  font-size: var(--fs-sm);
  font-weight: 700;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.version__metric-value--muted {
  color: var(--text-secondary);
}
.version__sep {
  flex: none;
  width: 1px;
  height: 30px;
  background: var(--border);
}

/* ---------- FilterBar ---------- */
.search {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 10px;
  border-radius: var(--r-md);
  border: 1px solid var(--border);
  background: var(--bg-panel);
  min-width: 190px;
}
.search:focus-within {
  border-color: var(--blade);
}
.search__icon {
  flex: none;
  color: var(--text-muted);
}
.search__input {
  flex: 1;
  min-width: 0;
  background: transparent;
  border: none;
  outline: none;
  color: var(--text-primary);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
}
.search__input::placeholder {
  color: var(--text-muted);
}
.search__clear {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  border: none;
  background: var(--bg-hover);
  color: var(--text-muted);
  cursor: pointer;
}
.filters {
  flex: none;
  display: flex;
  align-items: center;
  gap: 12px;
}
.filters__spacer {
  flex: 1;
}
/* 设计稿 RoleTabs：容器 padding 4 / 圆角 12，选中项是赤刃红实底 */
.filters__roles :deep(.segmented) {
  gap: 4px;
  padding: 4px;
  border-radius: 12px;
}
.filters__roles :deep(.segmented__item) {
  padding: 7px 16px;
  border-radius: 9px;
}
.filters__roles :deep(.segmented__item--active) {
  background: var(--blade);
  color: #fff;
}
.filter-chip {
  flex: none;
  height: 38px;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 14px;
  border-radius: 11px;
  background: var(--bg-panel);
  border: 1px solid var(--border);
  color: var(--text-muted);
}
.filter-chip__label {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.filter-chip__value {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-primary);
}
/* 静态 chip：不提供筛选的项，别让它看起来可点 */
.filter-chip--static {
  cursor: default;
}

/* 排序下拉（切换官方四个榜） */
.filter-select {
  position: relative;
  flex: none;
}
.filter-menu-backdrop {
  position: fixed;
  inset: 0;
  z-index: 20;
}
.filter-menu {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  z-index: 21;
  min-width: 132px;
  padding: 5px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  border-radius: 12px;
  background: var(--bg-elevated);
  border: 1px solid var(--border-strong);
  box-shadow: 0 12px 32px #00000066;
}
.filter-menu__item {
  padding: 8px 12px;
  border-radius: var(--r-sm);
  text-align: left;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
}
.filter-menu__item:hover {
  background: var(--bg-hover);
  color: var(--text-primary);
}
.filter-menu__item--active {
  background: var(--blade-soft);
  color: var(--blade-strong);
  font-weight: 600;
}

/* 统计加载 / 失败提示 */
.notice {
  flex: none;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 9px 14px;
  border-radius: 12px;
  background: var(--bg-panel);
  border: 1px solid var(--border);
  color: var(--text-muted);
}
.notice__text {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
}
.notice__spacer {
  flex: 1;
}
.notice__action {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--blade-strong);
}

/* ---------- TierTable ---------- */
.table {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  border-radius: 18px;
  background: var(--glass);
  border: 1px solid var(--border);
  backdrop-filter: blur(10px);
  overflow: hidden;
}
.table__head {
  flex: none;
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 13px 20px;
  background: var(--bg-elevated);
  border-bottom: 1px solid var(--border);
}
.table__th {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-muted);
}
/* 设计稿（当前版）「已知问题 1」：表格行区加 clip + 3px 滚动条 */
.table__body {
  flex: 1;
  min-height: 0;
  overflow: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--text-muted) var(--bg-panel);
}
.table__body::-webkit-scrollbar {
  width: 3px;
  height: 3px;
}
.table__body::-webkit-scrollbar-track {
  background: var(--bg-panel);
  border-radius: 2px;
}
.table__body::-webkit-scrollbar-thumb {
  background: var(--text-muted);
  border-radius: 2px;
}
.table__empty {
  padding: 20px;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

/* 列宽（设计稿 TableHead / Row 共用） */
.col--rank {
  flex: none;
  width: 48px;
}
.col--champ {
  flex: 1;
  min-width: 0;
}
.col--role {
  flex: none;
  width: 84px;
}
.col--tier {
  flex: none;
  width: 68px;
}
.col--num {
  flex: none;
  width: 88px;
}
.col--games {
  flex: none;
  width: 104px;
}
.col--spark {
  flex: none;
  width: 96px;
}
.col--center {
  text-align: center;
}
.col--right {
  text-align: right;
}

.tier-row {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 13px 20px;
  border-bottom: 1px solid var(--border);
}
.tier-row__rank {
  display: flex;
  align-items: center;
  justify-content: center;
}
.rank-badge {
  width: 26px;
  height: 26px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  font-weight: 700;
}
.rank-badge--1 {
  background: var(--blade-gold);
  color: var(--chip-dark);
}
.rank-badge--2,
.rank-badge--3 {
  background: var(--bg-hover);
  color: var(--text-primary);
}
.rank-text {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-muted);
}
.tier-row__champ {
  display: flex;
  align-items: center;
  gap: 12px;
  /* 作为容器查询的参照：英雄列被压窄时隐藏熟练度徽标（见 .mastery 的 @container） */
  container-type: inline-size;
}
.tier-row__names {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.tier-row__name {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tier-row__title {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
/*
 * 我的熟练度（真实数据）。
 * 设计稿的 8 列在 1440 宽度下已经占满整行（英雄列是仅剩的弹性列），
 * 再插一列 88px 会在窗口最小宽度 1200 时把整行挤出表格，所以做成「英雄」单元格里的徽标。
 */
.mastery {
  flex: none;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 3px 8px;
  border-radius: 6px;
  background: var(--bg-elevated);
}
.mastery__level {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  font-weight: 700;
  color: var(--blade-strong);
}
.mastery__points {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
}
/* 窗口缩到最小宽度时英雄列只剩 ~104px，藏掉徽标，保证不顶到「位置」列 */
@container (max-width: 240px) {
  .mastery {
    display: none;
  }
}
.tier-row__role {
  display: flex;
  align-items: center;
}
.role-chip {
  display: inline-flex;
  align-items: center;
  padding: 3px 9px;
  border-radius: 6px;
  background: var(--bg-elevated);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 500;
}
.role-chip--top {
  color: var(--loss);
}
.role-chip--jungle {
  color: var(--win);
}
.role-chip--mid {
  color: var(--blade-strong);
}
.role-chip--bot {
  color: var(--blade-gold);
}
/* 设计稿辅助是 #4BC0A5，tokens.css 没有对应令牌，用 --win 调亮近似 */
.role-chip--support {
  color: color-mix(in srgb, var(--win) 82%, #fff);
}
.tier-row__tier {
  display: flex;
  align-items: center;
  justify-content: center;
}
.tier-badge {
  display: inline-flex;
  align-items: center;
  padding: 3px 10px;
  border-radius: 7px;
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  font-weight: 700;
}
/* 设计稿 T1 底是 13% 透明度的金色 */
.tier-badge--t1 {
  background: color-mix(in srgb, var(--blade-gold) 13%, transparent);
  color: var(--blade-gold);
}
.tier-badge--t2,
.tier-badge--t3 {
  background: var(--bg-hover);
  color: var(--text-secondary);
}
.tier-row__num {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
}
.row-wr {
  font-weight: 600;
  color: var(--text-primary);
}
.row-delta {
  font-size: var(--fs-xs);
}
.row-delta--win {
  color: var(--win);
}
.row-delta--loss {
  color: var(--loss);
}
.row-delta--muted {
  color: var(--text-muted);
}
.tier-row__spark {
  display: flex;
  align-items: flex-end;
  justify-content: flex-end;
  gap: 4px;
  height: 24px;
}
.spark-bar {
  width: 6px;
  border-radius: 2px;
  background: var(--blade);
}
.spark-empty {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

.table__foot {
  flex: none;
  display: flex;
  align-items: center;
  padding: 13px 20px;
  background: var(--bg-elevated);
  border-top: 1px solid var(--border);
}
.table__info {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.table__spacer {
  flex: 1;
}
/* 设计稿页码按钮圆角 8（IconButton 默认 10） */
.table__foot :deep(.icon-btn) {
  border-radius: 8px;
}
.page-btn {
  width: 30px;
  height: 30px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  background: var(--bg-panel);
  border: 1px solid var(--border);
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-secondary);
}
.page-btn--active {
  background: var(--blade);
  border-color: transparent;
  color: #fff;
}
</style>

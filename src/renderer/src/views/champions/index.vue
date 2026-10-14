<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { getChampionMasteryScore, getLocalChampionMastery } from '@renderer/api'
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

/** 统计列（全部是 mock，见 TIER_SEEDS / RANK_CURVE_MOCK 的 TODO） */
interface MockStat {
  tier: string
  winRate: string
  delta: string
  deltaWin: boolean
  pickRate: string
  banRate: string
  games: string
  spark: number[]
}

/** 我的熟练度徽标（真实数据，来自 LCU 的 champion-mastery） */
interface MasteryBadge {
  /** 熟练度等级 */
  level: number
  /** 熟练度点数，已千分位格式化 */
  points: string
}

/** 表格行：英雄身份是真的，统计列是 mock；熟练度是真实数据（有才显示） */
interface TierRow extends MockStat {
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

/** 设计稿给定的梯队榜条目：统计值照抄设计稿 */
interface TierSeed {
  /** DDragon 英雄 id（championStore 的键），用来取真实名字 / 称号 / 图标 */
  id: string
  /** 设计稿里的中文名，DDragon 还没加载时当兜底文案，也用于按名兜底查找 */
  name: string
  title: string
  role: RoleKey
  tier: string
  winRate: number
  delta: number
  pickRate: number
  banRate: number
  games: number
  spark: number[]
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

/**
 * 梯队榜前 8 名：顺序、梯队、胜率、登场率、禁用率、对局数、近 7 日走势全部照抄设计稿。
 * 英雄本身按 DDragon id 去 championStore 里取真实名字 / 称号 / 图标。
 */
// TODO(数据源): 胜率 / 登场率 / Ban 率 / 梯队 / 近 7 日走势都拿不到——DDragon 只有英雄基础资料，
// LCU 也没有版本梯队接口。接真实统计源（第三方战绩站或本地战绩聚合）后替换这张表。
const TIER_SEEDS: TierSeed[] = [
  {
    id: 'Aatrox',
    name: '亚托克斯',
    title: '暗裔剑魔',
    role: 'top',
    tier: 'T1',
    winRate: 52.4,
    delta: 0.8,
    pickRate: 8.2,
    banRate: 12.4,
    games: 84120,
    spark: [8, 11, 9, 14, 17]
  },
  {
    id: 'AurelionSol',
    name: '奥瑞利安·索尔',
    title: '铸星龙王',
    role: 'mid',
    tier: 'T1',
    winRate: 53.1,
    delta: 1.2,
    pickRate: 6.8,
    banRate: 9.2,
    games: 62340,
    spark: [9, 10, 13, 12, 18]
  },
  {
    id: 'Kaisa',
    name: '卡莎',
    title: '虚空之女',
    role: 'bot',
    tier: 'T1',
    winRate: 51.8,
    delta: 0.3,
    pickRate: 11.4,
    banRate: 8.6,
    games: 118220,
    spark: [12, 10, 11, 15, 16]
  },
  {
    id: 'LeeSin',
    name: '盲僧',
    title: '盲僧',
    role: 'jungle',
    tier: 'T1',
    winRate: 50.9,
    delta: -0.2,
    pickRate: 14.2,
    banRate: 6.1,
    games: 142880,
    spark: [14, 12, 15, 11, 13]
  },
  {
    id: 'Thresh',
    name: '锤石',
    title: '魂锁典狱长',
    role: 'support',
    tier: 'T2',
    winRate: 51.2,
    delta: 0.5,
    pickRate: 7.6,
    banRate: 4.3,
    games: 68470,
    spark: [10, 13, 12, 14, 15]
  },
  {
    id: 'Yasuo',
    name: '亚索',
    title: '疾风剑豪',
    role: 'mid',
    tier: 'T2',
    winRate: 49.6,
    delta: -0.6,
    pickRate: 9.8,
    banRate: 11.2,
    games: 96540,
    spark: [15, 13, 11, 10, 9]
  },
  {
    id: 'Jinx',
    name: '金克丝',
    title: '暴走萝莉',
    role: 'bot',
    tier: 'T2',
    winRate: 50.4,
    delta: 0.1,
    pickRate: 6.2,
    banRate: 5.8,
    games: 58910,
    spark: [11, 12, 14, 13, 14]
  },
  {
    id: 'Leona',
    name: '蕾欧娜',
    title: '曙光女神',
    role: 'support',
    tier: 'T2',
    winRate: 51.6,
    delta: 0.4,
    pickRate: 5.4,
    banRate: 3.9,
    games: 44260,
    spark: [9, 11, 13, 12, 16]
  }
]

/** 第 9 名之后接的是真实英雄名单，但统计值同样没有来源，用一条确定性曲线生成（翻页数值稳定） */
// TODO(数据源): 同上，替换成真实统计
const RANK_CURVE_MOCK = {
  winRateBase: 49.4,
  winRateStep: 0.06,
  pickBase: 4.6,
  banBase: 6.2,
  gamesBase: 70000,
  deltaRange: 0.7
}

/**
 * 版本摘要里的兜底/假数据：
 * - `version` / `championCount` 只在 DDragon 还没加载时兜底（正常显示真实版本号与英雄总数）
 * - `updatedAt` / `analyzed` / `avgDuration` 没有任何来源，照抄设计稿
 */
// TODO(数据源): 无统计服务 —— 「数据更新」「分析对局」「平均对局时长」这三个指标拿不到真实数据，
// 先保留设计稿文案。`我的总熟练度` 已用 LCU 的 champion-mastery-score 做成真实数据。
const VERSION_SUMMARY_MOCK = {
  version: '14.24',
  updatedAt: '2 小时前',
  analyzed: '1,284 万',
  championCount: 168,
  avgDuration: '28:42'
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

function findEntry(id: string, name: string): ChampionEntry | undefined {
  const list = champions.value
  return list[id] ?? Object.values(list).find((item) => item.name === name)
}

function roleOf(tags?: string[]): { roleKey: RoleKey; roleLabel: string } {
  const hit = TAG_ROLES.find((item) => (tags ?? []).includes(item.tag))
  const roleKey = hit?.role ?? 'mid'
  return { roleKey, roleLabel: ROLE_LABELS[roleKey] }
}

function formatPercent(value: number): string {
  return `${value.toFixed(1)}%`
}

function formatDelta(delta: number): string {
  return `${delta >= 0 ? '+' : ''}${delta.toFixed(1)}%`
}

/** 第 9 名起的 mock 统计曲线 */
function curveStat(rank: number): MockStat {
  const offset = rank - TIER_SEEDS.length - 1
  const delta = Math.sin(offset * 1.7) * RANK_CURVE_MOCK.deltaRange
  return {
    tier: offset < PAGE_SIZE ? 'T2' : 'T3',
    winRate: formatPercent(RANK_CURVE_MOCK.winRateBase - offset * RANK_CURVE_MOCK.winRateStep),
    delta: formatDelta(delta),
    deltaWin: delta >= 0,
    pickRate: formatPercent(RANK_CURVE_MOCK.pickBase * Math.exp(-offset / 50) + 0.4),
    banRate: formatPercent(RANK_CURVE_MOCK.banBase * Math.exp(-offset / 60) + 0.6),
    games: groupNumber(Math.round(RANK_CURVE_MOCK.gamesBase * Math.exp(-offset / 80) + 2500)),
    spark: Array.from({ length: 5 }, (_, index) => 6 + ((rank * 3 + index * 5) % 13))
  }
}

/**
 * 完整梯队榜：设计稿的 8 条在前（顺序、统计值照抄设计稿），
 * 后面接真实英雄名单 —— 页脚要显示「共 168 位英雄」，所以后面的名次用真英雄补齐。
 */
const tierRows = computed<TierRow[]>(() => {
  const list = champions.value
  const seeded = new Set(TIER_SEEDS.map((seed) => seed.id))
  const rows: TierRow[] = TIER_SEEDS.map((seed, index) => {
    const entry = findEntry(seed.id, seed.name)
    const name = entry?.name ?? seed.name
    return {
      key: seed.id,
      rank: index + 1,
      name,
      title: entry?.title ?? seed.title,
      initial: name.slice(0, 1),
      icon: championIcon(entry),
      roleKey: seed.role,
      roleLabel: ROLE_LABELS[seed.role],
      tier: seed.tier,
      winRate: formatPercent(seed.winRate),
      delta: formatDelta(seed.delta),
      deltaWin: seed.delta >= 0,
      pickRate: formatPercent(seed.pickRate),
      banRate: formatPercent(seed.banRate),
      games: groupNumber(seed.games),
      spark: seed.spark,
      mastery: masteryOf(entry)
    }
  })

  for (const [id, entry] of Object.entries(list)) {
    const name = entry.name
    if (seeded.has(id) || !name) continue
    const rank = rows.length + 1
    rows.push({
      key: id,
      rank,
      name,
      title: entry.title ?? '',
      initial: name.slice(0, 1),
      icon: championIcon(entry),
      ...roleOf(entry.tags),
      ...curveStat(rank),
      mastery: masteryOf(entry)
    })
  }

  return rows
})

const filteredRows = computed<TierRow[]>(() => {
  if (role.value === 'all') return tierRows.value
  return tierRows.value.filter((row) => row.roleKey === role.value)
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

const versionText = computed(() => gameStore.version || VERSION_SUMMARY_MOCK.version)

const championCount = computed(
  () => Object.keys(champions.value).length || VERSION_SUMMARY_MOCK.championCount
)

/** 真实：LCU champion-mastery-score；拿不到（未连接客户端）时显示占位符 */
const masteryScoreText = computed(() =>
  masteryScore.value === null ? '--' : groupNumber(masteryScore.value)
)

const summaryMetrics = computed<SummaryMetric[]>(() => [
  { label: '数据更新', value: VERSION_SUMMARY_MOCK.updatedAt },
  { label: '分析对局', value: VERSION_SUMMARY_MOCK.analyzed },
  { label: '登场英雄', value: groupNumber(championCount.value) },
  // 设计稿的四个指标位都已有含义，这里在「登场英雄」后补一格展示真实的总熟练度分
  {
    label: '我的总熟练度',
    value: masteryScoreText.value,
    muted: masteryScore.value === null
  },
  { label: '平均对局时长', value: VERSION_SUMMARY_MOCK.avgDuration, muted: true }
])

function goPage(next: number): void {
  page.value = Math.min(Math.max(1, next), pageCount.value)
}

watch(role, () => {
  page.value = 1
})

onMounted(async () => {
  // 熟练度需要 LCU，交给下面的 useConnectedEffect（等自动连接就绪再拉）
  if (Object.keys(champions.value).length) return
  // 没走过 /connect 就进这个页面时补一次 DDragon 英雄名单，失败就保持设计稿兜底文案
  try {
    if (!gameStore.version) {
      const versions = await getGameVersion<string[]>()
      gameStore.version = versions[0] ?? ''
    }
    const info = await getChampionInfo<ChampionData>()
    championStore.champions = info.data
  } catch {
    // 未连接客户端 / 无网络：英雄名与首字用设计稿兜底，头像留空
  }
})

/* ---------------- 未连接态（设计稿 D6h8C） ---------------- */

/**
 * LCU 未连接时整页只显示状态卡：本页的熟练度、头像都要连上客户端 / DDragon 才有值。
 * `checking`（正在发现客户端）走加载态，避免刚启动就报「未检测到客户端」。
 */
const { connected, checking, error, reconnect, pickInstallPath } = useConnection()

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
  <div class="page" :class="{ 'page--status': !connected }">
    <!-- 未连接态（设计稿 D6h8C）：整页覆盖，下面的梯队表不渲染 -->
    <StatusCard
      v-if="!connected"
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

      <!-- FilterBar -->
      <div class="filters">
        <div class="filters__roles">
          <Segmented v-model="role" :options="ROLE_FILTERS" />
        </div>
        <span class="filters__spacer" />
        <button class="filter-chip" type="button">
          <AppIcon name="shield" :size="14" />
          <span class="filter-chip__label">段位</span>
          <span class="filter-chip__value">钻石+</span>
          <AppIcon name="chevron-down" :size="13" />
        </button>
        <button class="filter-chip" type="button">
          <AppIcon name="arrow-down-wide-narrow" :size="14" />
          <span class="filter-chip__label">排序</span>
          <span class="filter-chip__value">胜率</span>
          <AppIcon name="chevron-down" :size="13" />
        </button>
        <button class="filter-chip" type="button">
          <AppIcon name="calendar" :size="14" />
          <span class="filter-chip__label">周期</span>
          <span class="filter-chip__value">7 天</span>
          <AppIcon name="chevron-down" :size="13" />
        </button>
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
          <span class="table__th col--games col--right">对局数</span>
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
                class="row-delta tnum"
                :class="row.deltaWin ? 'row-delta--win' : 'row-delta--loss'">
                {{ row.delta }}
              </span>
            </div>

            <div class="tier-row__num col--num">
              <span class="tnum">{{ row.pickRate }}</span>
            </div>
            <div class="tier-row__num col--num">
              <span class="tnum">{{ row.banRate }}</span>
            </div>
            <div class="tier-row__num col--games">
              <span class="tnum">{{ row.games }}</span>
            </div>

            <div class="tier-row__spark col--spark">
              <span
                v-for="(bar, index) in row.spark"
                :key="index"
                class="spark-bar"
                :style="{ height: `${bar}px`, opacity: 0.35 + index * 0.13 }" />
            </div>
          </div>

          <p v-if="!pageRows.length" class="table__empty">当前没有符合条件的英雄</p>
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
  font-size: 10px;
  color: #fff;
  opacity: 0.85;
}
.version__badge-value {
  font-family: var(--font-body);
  font-size: 15px;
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
  font-size: 10px;
  color: var(--text-muted);
}
.version__metric-value {
  font-family: var(--font-body);
  font-size: 15px;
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
  font-size: 11px;
  color: var(--text-muted);
}
.filter-chip__value {
  font-family: var(--font-cn);
  font-size: 12px;
  font-weight: 600;
  color: var(--text-primary);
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
  font-size: 11px;
  font-weight: 600;
  color: var(--text-muted);
}
.table__body {
  flex: 1;
  min-height: 0;
  overflow: auto;
}
.table__empty {
  padding: 20px;
  font-family: var(--font-cn);
  font-size: 12px;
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
  font-size: 12px;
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
  font-size: 13px;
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
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tier-row__title {
  font-family: var(--font-cn);
  font-size: 11px;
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
  font-size: 10px;
  font-weight: 700;
  color: var(--blade-strong);
}
.mastery__points {
  font-family: var(--font-body);
  font-size: 10px;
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
  font-size: 11px;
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
  font-size: 11px;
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
  font-size: 13px;
  color: var(--text-secondary);
}
.row-wr {
  font-weight: 600;
  color: var(--text-primary);
}
.row-delta {
  font-size: 11px;
}
.row-delta--win {
  color: var(--win);
}
.row-delta--loss {
  color: var(--loss);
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
  font-size: 11px;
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
  font-size: 12px;
  font-weight: 600;
  color: var(--text-secondary);
}
.page-btn--active {
  background: var(--blade);
  border-color: transparent;
  color: #fff;
}
</style>

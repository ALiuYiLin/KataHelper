<script setup lang="ts">
/**
 * 对局展开面板 —— 设计稿 5 屏共用这一个壳：
 *   概览 `i7WJ81` / 构建 `d0Ve37` / 事件 `z56QY8` / 时间线 `gSxRz` / 详尽 `ILtsw`
 *
 * 数据全部复用 [`views/match/useMatchDetail`](../match/useMatchDetail.ts)
 * （LCU `games/{gameId}` 的 118 个字段 + `game-timelines` 的每分钟帧）。
 *
 * 现状（切片进度见 `git 历史中的 design-vs-implementation.md`）：
 * - 概览：按新设计重排（TeamHead + 战略点 + 46px PlayerRow 双伤害条）✅
 * - 事件 / 时间线：复用已有组件 ✅
 * - 构建：需要 SGP 的 `SKILL_LEVEL_UP` / `ITEM_PURCHASED` → S3
 * - 详尽：17 组 230 项统计 + Akari Score → S5
 */
import { computed, ref, watch } from 'vue'
import AppIcon from '@renderer/components/AppIcon.vue'
import type { SegmentOption } from '@renderer/components/ui/types'
import { routerPush } from '@renderer/router'
import { useConnectedEffect } from '@renderer/utils/connection'
import { kdaRatio } from '@renderer/utils/format'
import BuildsTab from '@renderer/views/match/BuildsTab.vue'
import DetailsTab from '@renderer/views/match/DetailsTab.vue'
import EventFeed from '@renderer/views/match/EventFeed.vue'
import TimelineTab from '@renderer/views/match/TimelineTab.vue'
import type { ScoreboardPlayer, TeamBlock } from '@renderer/views/match/types'
import { useMatchDetail } from '@renderer/views/match/useMatchDetail'
import MatchDetailBar from './MatchDetailBar.vue'
import MatchTeamBlock from './MatchTeamBlock.vue'
import type { TeamBlockVm } from './MatchTeamBlock.vue'
import type { ScoreboardRowVm } from './MatchScoreboardRow.vue'

const props = defineProps<{
  gameId: number
  myPuuid: string
}>()

type TabKey = 'overview' | 'builds' | 'events' | 'timeline' | 'detail'

/** 图标照设计稿 i7WJ81 的 TabBar：layout-dashboard / hammer / zap / activity / table */
const TABS: SegmentOption[] = [
  { value: 'overview', label: '概览', icon: 'layout-dashboard' },
  { value: 'builds', label: '构建', icon: 'hammer' },
  { value: 'events', label: '事件', icon: 'zap' },
  { value: 'timeline', label: '时间线', icon: 'activity' },
  { value: 'detail', label: '详尽', icon: 'table' }
]

const activeTab = ref<TabKey>('overview')

/**
 * `useMatchDetail` 要一个 `Ref<number>`，而 props 是响应式的 ——
 * 用 computed 包一层，路由切换（同一行展开另一局）时它会自己重新 load。
 */
const gameIdRef = computed(() => props.gameId)
const detail = useMatchDetail(gameIdRef as unknown as Parameters<typeof useMatchDetail>[0])

const {
  loading,
  error,
  header,
  teams,
  hasTimeline,
  eventRows,
  eventCount,
  replayBusy,
  replayMessage,
  playReplay,
  reload,
  sgpLoading,
  sgpError,
  sgpReady,
  loadSgp,
  sgpSummaryLoading,
  loadSgpSummary,
  skillOrders,
  skillMaxOrder,
  buildSteps,
  metricCurves,
  playerMetricSeries,
  detailPlayers
} = detail

/** 构建 tab 的玩家列表（双方 10 人，蓝方在前） */
const allPlayers = computed(() => teams.value.flatMap((team) => team.players))

watch(activeTab, (tab) => {
  // 构建要 DETAILS（技能加点/购买时间），详尽要 SUMMARY（challenges 等 200+ 字段）
  // 构建要加点/购买顺序；事件要「伤害明细」（victimDamage 只在 SGP 里有）
  if (tab === 'builds' || tab === 'events') void loadSgp()
  if (tab === 'detail') void loadSgpSummary()
})

// 首屏拉取交给「已连接」信号（和独立详情页同一套约定，见 useMatchDetail 末尾的注释）
useConnectedEffect(() => reload())

/** TabBar 右侧那行元信息：单双排位 · 32 分 14 秒 · 3 小时前 · 补丁 16.20 */
const metaText = computed(() =>
  [
    header.value.queueLabel,
    header.value.durationText,
    header.value.timeAgoText,
    header.value.versionText
  ]
    .filter(Boolean)
    .join(' · ')
)

function isMeOf(player: ScoreboardPlayer): boolean {
  return Boolean(props.myPuuid) && player.puuid === props.myPuuid
}

/** `kda` 是 "8 / 2 / 12" 这种格式，拆开才能给三个数字分别上色 */
function kdaParts(player: ScoreboardPlayer): [string, string, string] {
  const parts = String(player.kda ?? '')
    .split('/')
    .map((item) => item.trim())
  return [parts[0] ?? '0', parts[1] ?? '0', parts[2] ?? '0']
}

function ratioOf(player: ScoreboardPlayer): string {
  const [kills, deaths, assists] = kdaParts(player).map((item) => Number(item) || 0)
  return kdaRatio(kills, deaths, assists).toFixed(1)
}

function teamKdaText(team: TeamBlock): string {
  return `${team.kills} / ${team.deaths} / ${team.assists}`
}

/** 禁用只展示前 5 个，剩下的用 "+N"（设计稿的 More 胶囊） */
const MAX_BANS = 5
function visibleBans(team: TeamBlock): TeamBlock['bans'] {
  return team.bans.slice(0, MAX_BANS)
}
function extraBans(team: TeamBlock): number {
  return Math.max(0, team.bans.length - MAX_BANS)
}

/** 点某一行 → 看那个人的战绩（和入口同一套路由契约） */
function openPlayerRecord(player: ScoreboardPlayer): void {
  if (!player.puuid) return
  routerPush({
    path: '/record',
    query: { puuid: player.puuid, name: player.name }
  })
}

/* ---------------- 抽到 ./MatchTeamBlock.vue 的视图模型 ---------------- */

function rowVmOf(player: ScoreboardPlayer): ScoreboardRowVm {
  return {
    player,
    isMe: isMeOf(player),
    kda: kdaParts(player),
    ratio: ratioOf(player)
  }
}

const teamVms = computed<TeamBlockVm[]>(() =>
  teams.value.map((team) => ({
    team,
    teamKdaText: teamKdaText(team),
    visibleBans: visibleBans(team),
    extraBans: extraBans(team),
    rowVmOf
  }))
)
</script>

<template>
  <!-- 根节点上的 `-mt-0.5 gap-1` 不是随手加的：`business/record/MatchList.vue` 的历史
       `.detail { gap: 4px; margin-top: -2px }` 是页级 scoped CSS，而 Vue 会把父组件的
       scope id 也打到**子组件根节点**上 —— 它其实同时压住了这里的 `.detail`（`match-detail.css`
       原本写的是 gap 8）。MatchList 工具类化后那层覆盖只剩下包裹 div，所以这里把同样的
       margin/gap 显式补上，保证「展开的对局详情」跟改动前一模一样。 -->
  <div
    class="detail -mt-0.5 flex flex-col gap-1 rounded-lg border border-border bg-panel px-3 pt-[10px] pb-3">
    <!-- TabBar：5 个 tab + 元信息 + 重播 -->
    <MatchDetailBar
      v-model:tab="activeTab"
      :tabs="TABS"
      :meta-text="metaText"
      :replay-busy="replayBusy"
      :replay-message="replayMessage"
      @replay="playReplay" />

    <div v-if="replayMessage" class="detail__replay-msg font-cjk text-xs text-subtle">
      {{ replayMessage }}
    </div>

    <!-- 概览 -->
    <div v-if="activeTab === 'overview'" class="overview flex flex-col gap-2">
      <template v-if="teams.length">
        <MatchTeamBlock
          v-for="team in teamVms"
          :key="team.team.teamId"
          :vm="team"
          @open="openPlayerRecord" />
      </template>
      <div
        v-else
        class="hint flex items-center justify-center gap-2 px-4 py-[26px] font-cjk text-xs text-subtle">
        <AppIcon :name="loading ? 'loader-circle' : 'triangle-alert'" :size="18" />
        <span>{{ loading ? '正在拉取这一局的详情…' : error || '拿不到这一局的详情' }}</span>
      </div>
    </div>

    <!-- 事件 -->
    <div v-else-if="activeTab === 'events'" class="pane flex flex-col gap-2">
      <EventFeed :events="eventRows" scroll />
    </div>

    <!-- 时间线 -->
    <div v-else-if="activeTab === 'timeline'" class="pane flex flex-col gap-2">
      <TimelineTab
        :metric-curves="metricCurves"
        :player-series="playerMetricSeries"
        :players="allPlayers"
        :has-timeline="hasTimeline"
        :event-count="eventCount"
        :damage-ready="sgpReady"
        @reload="reload"
        @need-sgp="loadSgp" />
    </div>

    <!-- 构建 -->
    <div v-else-if="activeTab === 'builds'" class="pane flex flex-col gap-2">
      <BuildsTab
        v-if="allPlayers.length"
        :players="allPlayers"
        :default-puuid="myPuuid"
        :skill-orders="skillOrders"
        :skill-max-order="skillMaxOrder"
        :build-steps="buildSteps"
        :loading="sgpLoading"
        :error="sgpError" />
      <div
        v-else
        class="hint flex items-center justify-center gap-2 px-4 py-[26px] font-cjk text-xs text-subtle">
        <AppIcon :name="loading ? 'loader-circle' : 'triangle-alert'" :size="18" />
        <span>{{ loading ? '正在拉取这一局的详情…' : error || '拿不到这一局的详情' }}</span>
      </div>
    </div>

    <!-- 详尽 -->
    <div v-else class="pane flex flex-col gap-2">
      <p
        v-if="sgpSummaryLoading"
        class="pane__loading flex items-center gap-[6px] font-cjk text-xs text-subtle">
        <AppIcon name="loader-circle" :size="12" />
        正在从 SGP 补全 challenges 等字段…
      </p>
      <DetailsTab v-if="detailPlayers.length" :players="detailPlayers" :me-puuid="myPuuid" />
      <div
        v-else
        class="hint flex items-center justify-center gap-2 px-4 py-[26px] font-cjk text-xs text-subtle">
        <AppIcon :name="loading ? 'loader-circle' : 'triangle-alert'" :size="18" />
        <span>{{ loading ? '正在拉取这一局的详情…' : error || '拿不到这一局的详情' }}</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * 对局详情页：设计稿帧 `i2bLtq`「对局详情 · 全场数据」+ `BHGgT`「对局详情 · 符文与加点」。
 *
 * 两页共用一条 Tab（总览 / 符文与加点 / 时间线），在同一个路由 `/match/:gameId`
 * （`name: 'match-detail'`）里切换。
 *
 * - 数据层全在 `useMatchDetail.ts`（真实 / 占位都标在那边）
 * - 未连接：整页 `StatusCard state="disconnected"`，动作用 `@renderer/utils/connection`
 * - 首次拉取用 `useConnectedEffect`：页面会在自动连接完成前 mount，这时请求必失败且不会重试
 * - 「时间线」没有设计稿，用 game-timelines 的真实数据自建（见 TimelineTab.vue）
 */
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppIcon from '@renderer/components/AppIcon.vue'
import StatusCard from '@renderer/components/ui/StatusCard.vue'
import { useConnectedEffect, useConnection } from '@renderer/utils/connection'
import OverviewTab from './OverviewTab.vue'
import RunesTab from './RunesTab.vue'
import TimelineTab from './TimelineTab.vue'
import { useMatchDetail } from './useMatchDetail'

type TabKey = 'overview' | 'runes' | 'timeline'

const TABS: { key: TabKey; label: string; icon: string }[] = [
  // 设计稿总览的图标是 layout-dashboard，AppIcon 的注册表里没有它（不能改 components/），
  // 这里用同族的 bar-chart-3 代替，其余两个与设计稿一致。
  { key: 'overview', label: '总览', icon: 'bar-chart-3' },
  { key: 'runes', label: '符文与加点', icon: 'sparkles' },
  { key: 'timeline', label: '时间线', icon: 'history' }
]

const route = useRoute()
const router = useRouter()
const { connected, reconnect, pickInstallPath } = useConnection()

/** 点记分板里的某个玩家 → 去 TA 的战绩页（战绩页用 `?puuid=` 在"查看他人"模式下工作） */
function openSummonerRecord(puuid: string, name: string): void {
  void router.push({ path: '/record', query: { puuid, name } })
}

const gameId = computed(() => Number(route.params.gameId) || 0)
const {
  loading,
  error,
  game,
  header,
  teams,
  goldCurve,
  hasTimeline,
  laneSupported,
  damageSummary,
  myPerformance,
  teamCompare,
  objectiveEvents,
  eventCount,
  laneRows,
  buildRows,
  buildTotalText,
  runeRows,
  replayBusy,
  replayMessage,
  replayTone,
  playReplay,
  reload,
  metricCurves,
  sgpReady,
  loadSgp
} = useMatchDetail(gameId)

const activeTab = ref<TabKey>('overview')

/**
 * 首次拉取：在 `<script setup>` 顶层调用（不要放进 onMounted）。
 * 没连上就不跑，连上（含客户端重启后重新连上）时自动跑一次 —— 详情 /
 * 时间线 / 段位 / 装备四个请求都在 `reload()` 里，不会出现「连上前白跑一次、之后不重试」。
 */
useConnectedEffect(() => reload())

/** 头部第二行：时长 · 多久以前 · 补丁 */
const metaText = computed(() => {
  const parts: string[] = [header.value.durationText, header.value.timeAgoText]
  if (header.value.versionText) parts.push(`补丁 ${header.value.versionText}`)
  return parts.filter((item) => item).join(' · ')
})

/** 未连接 / 拉取失败时的动作：连接逻辑全部交给 utils/connection */
function onGateAction(key: string): void {
  if (key === 'reconnect') void reconnect()
  else if (key === 'pick-path') void pickInstallPath()
  else if (key === 'retry' || key === 'refresh') void reload()
}

function back(): void {
  void router.push({ name: 'record' })
}
</script>

<template>
  <div class="page">
    <div v-if="!connected" class="page__gate">
      <StatusCard class="page__status" state="disconnected" @action="onGateAction" />
    </div>

    <div v-else-if="loading" class="page__gate">
      <StatusCard
        class="page__status"
        state="loading"
        loading-text="正在从 LCU 拉取这一局的详情…" />
    </div>

    <div v-else-if="!game" class="page__gate">
      <StatusCard
        class="page__status"
        state="error"
        title="对局详情拉取失败"
        :sub="error || '没有拿到这一局的详情（gameId 可能不对）。'"
        @action="onGateAction" />
    </div>

    <template v-else>
      <header class="head">
        <button class="head__back" type="button" title="返回战绩" @click="back">
          <AppIcon name="chevron-left" :size="17" />
        </button>

        <span
          v-if="header.win !== null"
          class="head__pill"
          :class="header.win ? 'head__pill--win' : 'head__pill--loss'">
          <AppIcon :name="header.win ? 'trophy' : 'swords'" :size="15" />
          <span>{{ header.win ? '胜利' : '失败' }}</span>
        </span>

        <span class="head__info">
          <span class="head__queue">{{ header.queueLabel }} · {{ header.platformName }}</span>
          <span class="head__meta">{{ metaText }}</span>
        </span>

        <span class="head__spacer" />

        <span class="chip">
          <span class="chip__label">击杀</span>
          <span class="chip__row">
            <span class="chip__a tnum">{{ header.kills[0] }}</span>
            <span class="chip__sep">:</span>
            <span class="chip__b tnum">{{ header.kills[1] }}</span>
          </span>
        </span>

        <span class="chip">
          <span class="chip__label">经济</span>
          <span class="chip__row">
            <span class="chip__a tnum">{{ header.goldText[0] }}</span>
            <span class="chip__sep">:</span>
            <span class="chip__b tnum">{{ header.goldText[1] }}</span>
          </span>
        </span>

        <button class="head__replay" type="button" :disabled="replayBusy" @click="playReplay">
          <AppIcon name="play" :size="14" />
          <span>{{ replayBusy ? '正在请求…' : '查看重播' }}</span>
        </button>

        <span class="chip">
          <span class="chip__label">推塔</span>
          <span class="chip__row">
            <span class="chip__a tnum">{{ header.towers[0] }}</span>
            <span class="chip__sep">:</span>
            <span class="chip__b tnum">{{ header.towers[1] }}</span>
          </span>
        </span>

        <button class="head__more" type="button" title="更多操作">
          <AppIcon name="ellipsis" :size="17" />
        </button>
      </header>

      <p v-if="replayMessage" class="page__notice" :class="`page__notice--${replayTone}`">
        {{ replayMessage }}
      </p>

      <nav class="tabs">
        <button
          v-for="tab in TABS"
          :key="tab.key"
          class="tab"
          :class="{ 'tab--active': activeTab === tab.key }"
          type="button"
          @click="activeTab = tab.key">
          <AppIcon :name="tab.icon" :size="14" />
          <span class="tab__label">{{ tab.label }}</span>
        </button>
      </nav>

      <OverviewTab
        v-if="activeTab === 'overview'"
        :teams="teams"
        :gold-curve="goldCurve"
        :damage-summary="damageSummary"
        :my-performance="myPerformance"
        :team-compare="teamCompare"
        :objective-events="objectiveEvents"
        :event-count="eventCount"
        @select-player="openSummonerRecord" />

      <RunesTab
        v-else-if="activeTab === 'runes'"
        :rune-rows="runeRows"
        :lane-rows="laneRows"
        :lane-supported="laneSupported"
        :build-rows="buildRows"
        :build-total-text="buildTotalText" />

      <TimelineTab
        v-else
        :metric-curves="metricCurves"
        :has-timeline="hasTimeline"
        :event-count="eventCount"
        :damage-ready="sgpReady"
        @reload="reload"
        @need-sgp="loadSgp" />
    </template>
  </div>
</template>

<style scoped>
.page {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.page__gate {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
}
.page__status {
  width: 100%;
  max-width: 620px;
}
.page__notice {
  padding: 8px 12px;
  border-radius: var(--r-md);
  font-family: var(--font-cn);
  font-size: 11.5px;
}
.page__notice--loss {
  background: var(--loss-soft);
  color: var(--loss);
}
.page__notice--win {
  background: var(--win-soft);
  color: var(--win);
}
.page__notice--muted {
  background: var(--bg-elevated);
  color: var(--text-secondary);
}

/* ---------- DetailHeader ---------- */
.head {
  flex: none;
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 13px 18px;
  border-radius: var(--r-xl);
  background: var(--glass-2);
  border: 1px solid var(--border);
}
.head__back,
.head__more {
  flex: none;
  width: 34px;
  height: 34px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--r-md);
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  color: var(--text-secondary);
}
.head__back:hover,
.head__more:hover {
  filter: brightness(1.15);
}
.head__pill {
  flex: none;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 14px;
  border-radius: var(--r-md);
  font-family: var(--font-cn);
  font-size: 14px;
  font-weight: 700;
}
.head__pill--win {
  background: var(--win-soft);
  color: var(--win);
}
.head__pill--loss {
  background: var(--loss-soft);
  color: var(--loss);
}
.head__info {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}
.head__queue {
  font-family: var(--font-cn);
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary);
}
.head__meta {
  font-family: var(--font-cn);
  font-size: 11px;
  color: var(--text-muted);
}
.head__spacer {
  flex: 1;
}
.chip {
  flex: none;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  padding: 6px 14px;
  border-radius: var(--r-md);
  background: var(--bg-elevated);
}
.chip__label {
  font-family: var(--font-cn);
  font-size: 10px;
  color: var(--text-muted);
}
.chip__row {
  display: flex;
  align-items: center;
  gap: 7px;
}
.chip__a,
.chip__b,
.chip__sep {
  font-family: var(--font-body);
  font-size: 13px;
  font-weight: 700;
}
.chip__a {
  color: var(--win);
}
.chip__b {
  color: var(--loss);
}
.chip__sep {
  font-size: 11px;
  font-weight: 400;
  color: var(--text-muted);
}
.head__replay {
  flex: none;
  display: flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  padding: 0 13px;
  border-radius: var(--r-md);
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  color: var(--text-secondary);
  font-family: var(--font-cn);
  font-size: 11.5px;
  transition: filter 0.15s ease;
}
.head__replay:hover {
  filter: brightness(1.15);
}
.head__replay:disabled {
  opacity: 0.6;
}

/* ---------- Tabs ---------- */
.tabs {
  flex: none;
  display: flex;
  align-items: center;
  gap: 6px;
  height: 40px;
  border-bottom: 1px solid var(--border);
}
.tab {
  display: flex;
  align-items: center;
  gap: 7px;
  height: 38px;
  padding: 0 15px;
  border-bottom: 2px solid transparent;
  color: var(--text-muted);
}
.tab--active {
  border-bottom-color: var(--blade);
  color: var(--blade-strong);
}
.tab__label {
  font-family: var(--font-cn);
  font-size: 12.5px;
  color: var(--text-muted);
}
.tab--active .tab__label {
  font-weight: 600;
  color: var(--text-primary);
}
</style>

<script setup lang="ts">
/**
 * 对局展开面板 —— 设计稿 5 屏共用这一个壳：
 *   概览 `i7WJ81` / 构建 `d0Ve37` / 事件 `z56QY8` / 时间线 `gSxRz` / 详尽 `ILtsw`
 *
 * 数据全部复用 [`views/match/useMatchDetail`](../match/useMatchDetail.ts)
 * （LCU `games/{gameId}` 的 118 个字段 + `game-timelines` 的每分钟帧）。
 *
 * 现状（切片进度见 `docs/design-vs-implementation.md`）：
 * - 概览：按新设计重排（TeamHead + 战略点 + 46px PlayerRow 双伤害条）✅
 * - 事件 / 时间线：复用已有组件 ✅
 * - 构建：需要 SGP 的 `SKILL_LEVEL_UP` / `ITEM_PURCHASED` → S3
 * - 详尽：17 组 230 项统计 + Akari Score → S5
 */
import { computed, ref, watch } from 'vue'
import AppIcon from '@renderer/components/AppIcon.vue'
import Segmented from '@renderer/components/ui/Segmented.vue'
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

const props = defineProps<{
  gameId: number
  myPuuid: string
}>()

type TabKey = 'overview' | 'builds' | 'events' | 'timeline' | 'detail'

const TABS: SegmentOption[] = [
  { value: 'overview', label: '概览' },
  { value: 'builds', label: '构建' },
  { value: 'events', label: '事件' },
  { value: 'timeline', label: '时间线' },
  { value: 'detail', label: '详尽' }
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
  detailPlayers
} = detail

/** 构建 tab 的玩家列表（双方 10 人，蓝方在前） */
const allPlayers = computed(() => teams.value.flatMap((team) => team.players))

watch(activeTab, (tab) => {
  // 构建要 DETAILS（技能加点/购买时间），详尽要 SUMMARY（challenges 等 200+ 字段）
  if (tab === 'builds') void loadSgp()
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
</script>

<template>
  <div class="detail">
    <!-- TabBar：5 个 tab + 元信息 + 重播 -->
    <div class="detail__bar">
      <Segmented v-model="activeTab" :options="TABS" />
      <span class="detail__meta">{{ metaText }}</span>
      <button
        class="detail__replay"
        type="button"
        :disabled="replayBusy"
        :title="replayMessage || '在客户端里播放这一局的回放'"
        @click="playReplay">
        <AppIcon name="play" :size="11" />
        <span>重播</span>
      </button>
    </div>

    <div v-if="replayMessage" class="detail__replay-msg">{{ replayMessage }}</div>

    <!-- 概览 -->
    <div v-if="activeTab === 'overview'" class="overview">
      <template v-if="teams.length">
        <section v-for="team in teams" :key="team.teamId" class="team">
          <header class="team__head" :class="team.win ? 'team__head--win' : 'team__head--loss'">
            <span class="team__name">{{ team.name }}</span>
            <span class="team__result" :class="team.win ? 'is-win' : 'is-loss'">
              {{ team.win ? '胜利' : '失败' }}
            </span>
            <span class="team__kda">团队 {{ teamKdaText(team) }}</span>
            <span class="team__gold">总经济 {{ team.goldText }}</span>
            <span v-if="team.bans.length" class="team__bans">
              <span class="team__bans-label">禁用</span>
              <i
                v-for="ban in visibleBans(team)"
                :key="ban.championId"
                class="ban"
                :title="ban.name">
                <img v-if="ban.icon" :src="ban.icon" alt="" />
              </i>
              <span v-if="extraBans(team)" class="ban ban--more">+{{ extraBans(team) }}</span>
            </span>
          </header>

          <div class="team__objectives">
            <span class="objectives__label">战略点</span>
            <span v-for="cell in team.objectives" :key="cell.label" class="obj" :title="cell.label">
              <AppIcon :name="cell.icon" :size="12" />
              <b>{{ cell.count }}</b>
            </span>
            <span v-if="team.firstText" class="objectives__first">{{ team.firstText }}</span>
          </div>

          <div
            v-for="player in team.players"
            :key="player.participantId"
            class="player"
            :class="{ 'player--me': isMeOf(player) }"
            :title="`查看 ${player.name} 的对局记录`"
            @click="openPlayerRecord(player)">
            <div class="player__id">
              <span class="avatar">
                <img v-if="player.championIcon" :src="player.championIcon" alt="" />
                <span v-else class="avatar__initial">{{ player.initial }}</span>
                <i class="avatar__lv">{{ player.level }}</i>
              </span>
              <span class="cfg">
                <i v-for="(icon, index) in player.spellIcons" :key="index" class="cfg__spell">
                  <img v-if="icon" :src="icon" alt="" />
                </i>
                <i class="cfg__rune cfg__rune--k">
                  <img v-if="player.keystoneRune?.icon" :src="player.keystoneRune.icon" alt="" />
                </i>
                <i class="cfg__rune">
                  <img v-if="player.subRune?.icon" :src="player.subRune.icon" alt="" />
                </i>
              </span>
              <span class="names">
                <span class="names__name">{{ player.name }}</span>
                <span class="names__rank">{{ player.rank }}</span>
              </span>
            </div>

            <div class="cell cell--kda">
              <span class="kda-row">
                <b>{{ kdaParts(player)[0] }}</b>
                <span class="kda-sep">/</span>
                <b class="kda-death">{{ kdaParts(player)[1] }}</b>
                <span class="kda-sep">/</span>
                <b>{{ kdaParts(player)[2] }}</b>
              </span>
              <span class="kda-sub">
                KDA {{ ratioOf(player) }} · 参团 {{ player.participation }}%
              </span>
            </div>

            <div class="cell cell--dmg">
              <div class="dmg">
                <span class="dmg__num">{{ player.damageText }}</span>
                <i class="dmg__bar"><b :style="{ width: `${player.damagePercent}%` }" /></i>
              </div>
              <div class="dmg dmg--taken">
                <span class="dmg__num">{{ player.damageTakenText }}</span>
                <i class="dmg__bar"><b :style="{ width: `${player.damageTakenPercent}%` }" /></i>
              </div>
            </div>

            <div class="cell cell--cs">
              <span class="cell__main">{{ player.cs }}</span>
              <span class="cell__sub">{{ player.csPerMin }}</span>
            </div>

            <div class="cell cell--gold">
              <span class="cell__main">{{ player.goldText }}</span>
              <span class="cell__sub">{{ player.goldPerMin }}</span>
            </div>

            <div class="items">
              <i v-for="(icon, index) in player.items" :key="index" class="item">
                <img v-if="icon" :src="icon" alt="" />
              </i>
              <i class="item item--trinket">
                <img v-if="player.trinket" :src="player.trinket" alt="" />
              </i>
            </div>
          </div>
        </section>
      </template>
      <div v-else class="hint">
        <AppIcon :name="loading ? 'loader-circle' : 'triangle-alert'" :size="18" />
        <span>{{ loading ? '正在拉取这一局的详情…' : error || '拿不到这一局的详情' }}</span>
      </div>
    </div>

    <!-- 事件 -->
    <div v-else-if="activeTab === 'events'" class="pane">
      <EventFeed :events="eventRows" scroll />
    </div>

    <!-- 时间线 -->
    <div v-else-if="activeTab === 'timeline'" class="pane">
      <TimelineTab
        :metric-curves="metricCurves"
        :has-timeline="hasTimeline"
        :event-count="eventCount"
        :damage-ready="sgpReady"
        @reload="reload"
        @need-sgp="loadSgp" />
    </div>

    <!-- 构建 -->
    <div v-else-if="activeTab === 'builds'" class="pane">
      <BuildsTab
        v-if="allPlayers.length"
        :players="allPlayers"
        :default-puuid="myPuuid"
        :skill-orders="skillOrders"
        :skill-max-order="skillMaxOrder"
        :build-steps="buildSteps"
        :loading="sgpLoading"
        :error="sgpError" />
      <div v-else class="hint">
        <AppIcon :name="loading ? 'loader-circle' : 'triangle-alert'" :size="18" />
        <span>{{ loading ? '正在拉取这一局的详情…' : error || '拿不到这一局的详情' }}</span>
      </div>
    </div>

    <!-- 详尽 -->
    <div v-else class="pane">
      <p v-if="sgpSummaryLoading" class="pane__loading">
        <AppIcon name="loader-circle" :size="12" />
        正在从 SGP 补全 challenges 等字段…
      </p>
      <DetailsTab v-if="detailPlayers.length" :players="detailPlayers" :me-puuid="myPuuid" />
      <div v-else class="hint">
        <AppIcon :name="loading ? 'loader-circle' : 'triangle-alert'" :size="18" />
        <span>{{ loading ? '正在拉取这一局的详情…' : error || '拿不到这一局的详情' }}</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.detail {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px 12px;
  border-radius: var(--r-lg);
  background: var(--bg-panel);
  border: 1px solid var(--border);
}

/* ---------------------------------------------------------------- TabBar */
.detail__bar {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 32px;
}
.detail__meta {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.detail__replay {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 26px;
  padding: 0 10px;
  border-radius: var(--r-sm);
  border: 1px solid var(--border);
  background: var(--bg-hover);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
  cursor: pointer;
}
.detail__replay:hover:not(:disabled) {
  color: var(--text-primary);
  border-color: var(--blade);
}
.detail__replay:disabled {
  opacity: 0.5;
  cursor: default;
}
.detail__replay-msg {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

/* ----------------------------------------------------------------- 概览 */
.overview {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.team {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.team__head {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 38px;
  padding: 0 8px;
  border-radius: var(--r-md) var(--r-md) 0 0;
  background: var(--bg-elevated);
}
.team__name {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-primary);
}
.team__result {
  padding: 1px 7px;
  border-radius: 999px;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
}
.team__result.is-win {
  background: var(--win-soft, #35c08a1f);
  color: var(--win);
}
.team__result.is-loss {
  background: var(--loss-soft, #e055681f);
  color: var(--loss);
}
.team__kda,
.team__gold {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
}
.team__gold {
  color: var(--accent-gold);
}
.team__bans {
  display: flex;
  align-items: center;
  gap: 3px;
  margin-left: auto;
}
.team__bans-label {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.ban {
  width: 16px;
  height: 16px;
  border-radius: 4px;
  overflow: hidden;
  background: var(--slot);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.ban img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  filter: grayscale(1);
  opacity: 0.7;
}
.ban--more {
  width: auto;
  padding: 0 5px;
  background: transparent;
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

.team__objectives {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 26px;
  padding: 0 8px;
  border-radius: 0 0 var(--r-md) var(--r-md);
  background: var(--bg-panel);
  border: 1px solid var(--border);
  border-top: none;
}
.objectives__label {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.obj {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  color: var(--text-secondary);
}
.obj b {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-primary);
}
.objectives__first {
  margin-left: auto;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

/* ------------------------------------------------------------- PlayerRow */
.player {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 46px;
  padding: 0 8px;
  border-radius: var(--r-md);
  cursor: pointer;
  transition: background 0.15s ease;
}
.player:hover {
  background: var(--bg-hover);
}
.player--me {
  background: var(--blade-soft);
}
.player__id {
  display: flex;
  align-items: center;
  gap: 7px;
  flex: 1;
  min-width: 0;
}
.avatar {
  position: relative;
  flex: none;
  width: 34px;
  height: 34px;
  border-radius: 9px;
  overflow: hidden;
  background: var(--slot);
  display: flex;
  align-items: center;
  justify-content: center;
}
.avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.avatar__initial {
  font-family: var(--font-cn);
  font-size: var(--fs-sm);
  font-weight: 700;
  color: #fff;
}
.avatar__lv {
  position: absolute;
  right: 0;
  bottom: 0;
  min-width: 18px;
  height: 14px;
  padding: 0 2px;
  border-radius: 4px 0 0 0;
  background: #0a0d13cc;
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  font-style: normal;
  color: #fff;
  text-align: center;
  line-height: 14px;
}
.cfg {
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: none;
}
.cfg__spell,
.cfg__rune {
  width: 15px;
  height: 15px;
  border-radius: 3px;
  overflow: hidden;
  background: var(--slot);
  display: flex;
  align-items: center;
  justify-content: center;
}
.cfg__spell img,
.cfg__rune img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.cfg__rune {
  width: 13px;
  height: 13px;
  border-radius: 50%;
}
.cfg__rune--k {
  background: var(--slot-strong, var(--slot));
}
.names {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}
.names__name {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.player--me .names__name {
  color: var(--blade-strong);
  font-weight: 600;
}
.names__rank {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

.cell {
  flex: none;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 1px;
}
.cell--kda {
  width: 104px;
}
.kda-row {
  display: flex;
  align-items: baseline;
  gap: 2px;
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-primary);
}
.kda-sep {
  color: var(--text-muted);
}
.kda-death {
  color: var(--loss);
}
.kda-sub {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.cell--dmg {
  width: 188px;
  gap: 3px;
}
.dmg {
  display: flex;
  align-items: center;
  gap: 6px;
}
.dmg__num {
  flex: none;
  width: 34px;
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
  text-align: right;
}
.dmg__bar {
  flex: 1;
  height: 4px;
  border-radius: 2px;
  background: var(--slot);
  overflow: hidden;
}
.dmg__bar b {
  display: block;
  height: 100%;
  border-radius: 2px;
  background: var(--blade);
}
.dmg--taken .dmg__bar b {
  background: var(--text-muted);
}
.cell--cs {
  width: 64px;
  align-items: flex-end;
}
.cell--gold {
  width: 74px;
  align-items: flex-end;
}
.cell__main {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-primary);
}
.cell__sub {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.items {
  flex: none;
  display: flex;
  gap: 2px;
}
.item {
  width: 18px;
  height: 18px;
  border-radius: 4px;
  overflow: hidden;
  background: var(--slot);
  display: flex;
  align-items: center;
  justify-content: center;
}
.item img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.item--trinket {
  margin-left: 2px;
  outline: 1px solid var(--border);
}

/* ------------------------------------------------------------- 其它 tab */
.pane {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.pane--todo {
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 26px 16px;
  color: var(--text-muted);
  text-align: center;
}
.pane--todo p {
  max-width: 420px;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  line-height: 1.6;
}
.pane__loading {
  display: flex;
  align-items: center;
  gap: 6px;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.hint {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 26px 16px;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
</style>

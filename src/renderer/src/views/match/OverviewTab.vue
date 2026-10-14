<script setup lang="ts">
/**
 * 「总览」Tab（设计稿帧 `i2bLtq`「对局详情 · 全场数据」）。
 *
 * 左列：记分板 + 经济差曲线 + 伤害构成
 * 右列：我的表现 / 队伍数据对比 / 目标与事件
 *
 * 除了「我的表现」卡片上的评分与点评后半句，其它数值都是真算的
 * （来源见 useMatchDetail.ts 的注释）。
 */
import GlassCard from '@renderer/components/ui/GlassCard.vue'
import WinRateDonut from '@renderer/components/ui/WinRateDonut.vue'
import EventFeed from './EventFeed.vue'
import GoldCurve from './GoldCurve.vue'
import Scoreboard from './Scoreboard.vue'
import type {
  CompareRow,
  DamageSummary,
  EventRow,
  GoldCurvePoint,
  MyPerformance,
  TeamBlock
} from './types'

defineProps<{
  teams: TeamBlock[]
  goldCurve: GoldCurvePoint[]
  damageSummary: DamageSummary
  myPerformance: MyPerformance
  teamCompare: CompareRow[]
  objectiveEvents: EventRow[]
  eventCount: number
}>()

/** 点记分板某一行 → 往上抛（页面里跳去那个人的战绩） */
defineEmits<{ selectPlayer: [puuid: string, name: string] }>()
</script>

<template>
  <div class="main">
    <div class="main__left">
      <Scoreboard
        :teams="teams"
        @select-player="(puuid, name) => $emit('selectPlayer', puuid, name)" />

      <div class="main__charts">
        <GoldCurve :points="goldCurve" />

        <GlassCard class="breakdown" :padding="16" :gap="5" :radius="16">
          <template #header>
            <span class="card__title">伤害构成</span>
            <span class="card__spacer" />
            <span class="card__value tnum">总计 {{ damageSummary.totalText }}</span>
          </template>
          <div v-for="part in damageSummary.parts" :key="part.label" class="part">
            <span class="part__label">{{ part.label }}</span>
            <span class="part__track">
              <span
                class="part__fill"
                :style="{ width: `${part.percent}%`, background: part.tone }" />
            </span>
            <span class="part__value tnum">{{ part.percent }}%</span>
          </div>
          <div class="part part--compare">
            <span class="part__label">队伍伤害</span>
            <span class="part__track part__track--thick">
              <span class="part__a" :style="{ width: `${damageSummary.minePercent}%` }" />
              <span class="part__b" :style="{ width: `${100 - damageSummary.minePercent}%` }" />
            </span>
            <span class="part__value part__value--muted tnum">
              {{ damageSummary.mineText }} : {{ damageSummary.theirsText }}
            </span>
          </div>
        </GlassCard>
      </div>
    </div>

    <aside class="main__rail">
      <GlassCard :padding="16" :gap="10" :radius="16">
        <template #header>
          <span class="card__title">我的表现</span>
          <span class="card__spacer" />
          <span class="rate tnum">{{ myPerformance.rating }}</span>
        </template>
        <div class="perf">
          <WinRateDonut :percent="myPerformance.sharePercent" :size="78" tone="blade" />
          <div class="perf__stats">
            <div class="perf__row">
              <span class="perf__key">KDA</span>
              <span class="perf__value tnum">{{ myPerformance.kdaRatio }}</span>
            </div>
            <div class="perf__row">
              <span class="perf__key">参团率</span>
              <span class="perf__value tnum">{{ myPerformance.participation }}%</span>
            </div>
            <div class="perf__row">
              <span class="perf__key">视野得分</span>
              <span class="perf__value tnum">{{ myPerformance.vision }}</span>
            </div>
            <div class="perf__row">
              <span class="perf__key">补刀</span>
              <span class="perf__value tnum">
                {{ myPerformance.cs }} ({{ myPerformance.csPerMin }})
              </span>
            </div>
          </div>
        </div>
        <span class="card__div" />
        <p class="perf__note">{{ myPerformance.note }}</p>
      </GlassCard>

      <GlassCard :padding="16" :gap="6" :radius="16">
        <template #header>
          <span class="card__title">队伍数据对比</span>
          <span class="card__spacer" />
          <span class="legend">
            <span class="legend__dot legend__dot--blue" />
            <span class="legend__text">蓝</span>
          </span>
          <span class="legend">
            <span class="legend__dot legend__dot--red" />
            <span class="legend__text">红</span>
          </span>
        </template>
        <div v-for="row in teamCompare" :key="row.label" class="cmp">
          <span class="cmp__label">{{ row.label }}</span>
          <span class="cmp__value cmp__value--a tnum">{{ row.aText }}</span>
          <span class="cmp__track">
            <span class="cmp__seg cmp__seg--a" :style="{ width: `${row.aPercent}%` }" />
            <span class="cmp__seg cmp__seg--b" :style="{ width: `${row.bPercent}%` }" />
          </span>
          <span class="cmp__value tnum">{{ row.bText }}</span>
        </div>
      </GlassCard>

      <GlassCard :padding="16" :gap="5" :radius="16">
        <template #header>
          <span class="card__title">目标与事件</span>
          <span class="card__spacer" />
          <span class="card__value tnum">{{ eventCount }} 个事件</span>
        </template>
        <EventFeed :events="objectiveEvents" :limit="6" />
      </GlassCard>
    </aside>
  </div>
</template>

<style scoped>
.main {
  flex: 1;
  min-height: 0;
  display: flex;
  gap: 16px;
  align-items: flex-start;
}
.main__left {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.main__rail {
  flex: none;
  width: 290px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.main__charts {
  display: flex;
  gap: 14px;
  align-items: stretch;
  min-height: 190px;
}
.main__charts > :first-child {
  flex: 1;
  min-width: 0;
}
.breakdown {
  flex: none;
  width: 300px;
}

/* ---------- 卡片头（GlassCard 的 header 插槽内容） ---------- */
.card__title {
  font-family: var(--font-cn);
  font-size: 12px;
  font-weight: 600;
  color: var(--text-primary);
}
.card__spacer {
  flex: 1;
}
.card__value {
  font-family: var(--font-body);
  font-size: 11px;
  font-weight: 600;
  color: var(--text-secondary);
}
.card__div {
  height: 1px;
  background: var(--border);
}
.rate {
  font-family: var(--font-body);
  font-size: 12px;
  font-weight: 700;
  color: var(--blade-gold);
}

/* ---------- 伤害构成 ---------- */
.part {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 28px;
}
.part--compare {
  height: 28px;
  border-top: 1px solid var(--border);
  padding-top: 5px;
}
.part__label {
  flex: none;
  width: 56px;
  font-family: var(--font-cn);
  font-size: 10px;
  color: var(--text-muted);
}
.part__track {
  flex: none;
  display: flex;
  width: 120px;
  height: 6px;
  border-radius: 3px;
  background: var(--bg-hover);
  overflow: hidden;
}
.part__track--thick {
  height: 8px;
  border-radius: 4px;
}
.part__fill {
  display: block;
  height: 100%;
  border-radius: 3px;
}
.part__a {
  height: 100%;
  background: var(--win);
}
.part__b {
  height: 100%;
  background: var(--loss);
  opacity: 0.75;
}
.part__value {
  flex: 1;
  min-width: 0;
  text-align: right;
  font-family: var(--font-body);
  font-size: 11px;
  font-weight: 600;
  color: var(--text-primary);
}
.part__value--muted {
  font-size: 10.5px;
  font-weight: 400;
  color: var(--text-secondary);
}

/* ---------- 我的表现 ---------- */
.perf {
  display: flex;
  align-items: center;
  gap: 14px;
}
.perf__stats {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.perf__row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.perf__key {
  flex: none;
  width: 56px;
  font-family: var(--font-cn);
  font-size: 10px;
  color: var(--text-muted);
}
.perf__value {
  flex: 1;
  min-width: 0;
  text-align: right;
  font-family: var(--font-body);
  font-size: 11.5px;
  font-weight: 600;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.perf__note {
  font-family: var(--font-cn);
  font-size: 10px;
  color: var(--text-muted);
}

/* ---------- 队伍数据对比 ---------- */
.legend {
  display: flex;
  align-items: center;
  gap: 4px;
}
.legend__dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
}
.legend__dot--blue {
  background: var(--win);
}
.legend__dot--red {
  background: var(--loss);
}
.legend__text {
  font-family: var(--font-cn);
  font-size: 9.5px;
  color: var(--text-muted);
}
.cmp {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 24px;
}
.cmp__label {
  flex: none;
  width: 54px;
  font-family: var(--font-cn);
  font-size: 10px;
  color: var(--text-muted);
}
.cmp__value {
  flex: none;
  width: 38px;
  text-align: left;
  font-family: var(--font-body);
  font-size: 10.5px;
  font-weight: 600;
  color: var(--loss);
}
.cmp__value--a {
  text-align: right;
  color: var(--win);
}
.cmp__track {
  flex: none;
  display: flex;
  width: 106px;
  height: 6px;
  border-radius: 3px;
  background: var(--bg-hover);
  overflow: hidden;
}
.cmp__seg {
  height: 100%;
}
.cmp__seg--a {
  background: var(--win);
  opacity: 0.85;
}
.cmp__seg--b {
  background: var(--loss);
  opacity: 0.75;
}
</style>

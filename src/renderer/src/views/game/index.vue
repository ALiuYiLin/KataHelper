<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import AppIcon from '@renderer/components/AppIcon.vue'
import { useSummonerStore } from '@renderer/store/summoner'
import ChampionPanel from './ChampionPanel.vue'
import TeamColumn from './TeamColumn.vue'
import {
  AUTO_ACCEPT_MOCK,
  COMPOSITION_MOCK,
  PHASE_ACTIVE_STEP,
  PHASE_CHIP_MOCK,
  PHASE_STEPS,
  PREDICTION_MOCK,
  QUEUE_MOCK,
  TEAMS_MOCK
} from './mock'

const summoner = useSummonerStore()

/** 自动接受开关：纯本地状态，项目里没有任何自动接受实现，不落盘也不发请求 */
const autoAccept = ref(AUTO_ACCEPT_MOCK.on)

/**
 * 设计稿 TeamsRow 的子节点顺序就是「蓝色方 → 我的选择 → 红色方」，
 * 这里照抄设计稿的层级与顺序。
 */
const blueTeam = computed(() => TEAMS_MOCK.find((team) => team.side === 'blue') ?? TEAMS_MOCK[0])
const redTeam = computed(() => TEAMS_MOCK.find((team) => team.side === 'red') ?? TEAMS_MOCK[1])
/** 双方禁选加起来是设计稿里的 5 / 10 */
const banTotal = computed(() => blueTeam.value.bans.length + redTeam.value.bans.length)

/** 阵容分析里三项能力的配色 */
const metricTone: Record<string, string> = {
  win: 'metric__value--win',
  blade: 'metric__value--blade',
  gold: 'metric__value--gold'
}

onMounted(() => {
  // 只是为了让「你」这一行显示真实召唤师名字 / 段位；选人数据依旧没有来源
  void summoner.load()
})
</script>

<template>
  <div class="page">
    <!-- 顶栏：布局层已经提供 TopBar，设计稿 TopBar 里的阶段胶囊与自动接受开关放在页面内容顶部 -->
    <div class="topline">
      <div class="topline__phase">
        <span class="topline__pulse" />
        <span class="topline__phase-text">{{ PHASE_CHIP_MOCK }}</span>
      </div>
      <span class="topline__flex" />
      <div class="topline__auto">
        <span class="topline__auto-label">{{ AUTO_ACCEPT_MOCK.label }}</span>
        <span
          class="topline__knob"
          :class="{ 'topline__knob--on': autoAccept }"
          role="switch"
          :aria-checked="autoAccept"
          @click="autoAccept = !autoAccept">
          <span class="topline__knob-dot" />
        </span>
        <span class="topline__auto-state">{{ autoAccept ? '开' : '关' }}</span>
      </div>
    </div>

    <!-- MatchStatus -->
    <section class="status">
      <div class="status__queue">
        <span class="status__queue-name">{{ QUEUE_MOCK.queue }}</span>
        <span class="status__queue-sub">{{ QUEUE_MOCK.sub }}</span>
      </div>
      <span class="status__vdiv" />
      <div class="status__steps">
        <div v-for="(step, index) in PHASE_STEPS" :key="step" class="status__step">
          <AppIcon
            v-if="index < PHASE_ACTIVE_STEP"
            name="circle-check"
            :size="15"
            class="status__step-done" />
          <span
            v-else
            class="status__step-dot"
            :class="{ 'status__step-dot--next': index === PHASE_ACTIVE_STEP }" />
          <span
            class="status__step-label"
            :class="{ 'status__step-label--active': index === PHASE_ACTIVE_STEP }">
            {{ step }}
          </span>
        </div>
      </div>
      <span class="status__flex" />
      <div class="status__timer">
        <span class="status__timer-label">{{ QUEUE_MOCK.timerLabel }}</span>
        <span class="status__timer-value">{{ QUEUE_MOCK.timerValue }}</span>
        <span class="status__timer-unit">{{ QUEUE_MOCK.timerUnit }}</span>
      </div>
    </section>

    <!-- TeamsRow：蓝色方 → 我的选择 → 红色方 -->
    <section class="teams">
      <TeamColumn :team="blueTeam" :ban-total="banTotal" />
      <ChampionPanel />
      <TeamColumn :team="redTeam" :ban-total="banTotal" />
    </section>

    <!-- BottomRow -->
    <section class="bottom">
      <section class="compose">
        <header class="compose__head">
          <span class="compose__title">阵容分析</span>
          <span class="compose__flex" />
          <span class="compose__sub">{{ COMPOSITION_MOCK.sub }}</span>
        </header>
        <div class="compose__damage">
          <div v-for="row in COMPOSITION_MOCK.damage" :key="row.label" class="damage">
            <div class="damage__top">
              <span class="damage__pct" :style="{ color: row.color }">{{ row.pct }}</span>
              <span class="damage__label">{{ row.label }}</span>
            </div>
            <span class="damage__bar">
              <span
                class="damage__fill"
                :style="{ width: `${row.width}px`, background: row.color }" />
            </span>
          </div>
        </div>
        <div class="compose__metrics">
          <div v-for="metric in COMPOSITION_MOCK.metrics" :key="metric.label" class="metric">
            <span class="metric__label">{{ metric.label }}</span>
            <span class="metric__flex" />
            <span class="metric__value" :class="metricTone[metric.tone]">{{ metric.value }}</span>
          </div>
        </div>
      </section>

      <section class="predict">
        <header class="predict__head">
          <span class="predict__title">对局预测</span>
          <span class="predict__flex" />
          <span class="predict__sub">{{ PREDICTION_MOCK.sub }}</span>
        </header>
        <div class="predict__bar">
          <div class="predict__share predict__share--blue" :style="{ flex: PREDICTION_MOCK.blue }">
            <span>{{ PREDICTION_MOCK.blue }}%</span>
          </div>
          <div class="predict__share predict__share--red" :style="{ flex: PREDICTION_MOCK.red }">
            <span>{{ PREDICTION_MOCK.red }}%</span>
          </div>
        </div>
        <div class="predict__labels">
          <span class="predict__left">{{ PREDICTION_MOCK.left }}</span>
          <span class="predict__flex" />
          <span class="predict__right">{{ PREDICTION_MOCK.right }}</span>
        </div>
      </section>
    </section>
  </div>
</template>

<style scoped>
/* 对应设计稿 Content: gap 16 padding 24（内容区的 padding 已由 layout 提供） */
.page {
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

/* ---------- TopBar 内的阶段胶囊 + 自动接受开关 ---------- */
.topline {
  flex: none;
  display: flex;
  align-items: center;
  gap: 14px;
}
.topline__phase {
  display: flex;
  align-items: center;
  gap: 9px;
  height: 36px;
  padding: 0 14px;
  border-radius: var(--r-md);
  background: var(--blade-soft);
}
.topline__pulse {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--blade);
}
.topline__phase-text {
  font-family: var(--font-cn);
  font-size: 12px;
  font-weight: 600;
  color: var(--blade-strong);
}
.topline__flex {
  flex: 1;
}
.topline__auto {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 36px;
  padding: 0 6px 0 14px;
  border-radius: 18px;
  background: var(--bg-panel);
  border: 1px solid var(--border);
}
.topline__auto-label {
  font-family: var(--font-cn);
  font-size: 12px;
  color: var(--text-secondary);
}
.topline__knob {
  width: 38px;
  height: 22px;
  border-radius: 11px;
  padding: 3px;
  background: var(--bg-hover);
  display: flex;
  align-items: center;
  justify-content: flex-start;
  cursor: pointer;
}
.topline__knob--on {
  background: var(--blade);
  justify-content: flex-end;
}
.topline__knob-dot {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #fff;
}
.topline__auto-state {
  font-family: var(--font-cn);
  font-size: 11px;
  font-weight: 600;
  color: var(--blade-strong);
}

/* ---------- MatchStatus ---------- */
.status {
  flex: none;
  display: flex;
  align-items: center;
  gap: 18px;
  padding: 12px 20px;
  border-radius: 16px;
  background: var(--glass);
  border: 1px solid var(--border);
}
.status__queue {
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.status__queue-name {
  font-family: var(--font-cn);
  font-size: 14px;
  font-weight: 700;
  color: var(--text-primary);
}
.status__queue-sub {
  font-family: var(--font-cn);
  font-size: 11px;
  color: var(--text-muted);
}
.status__vdiv {
  width: 1px;
  height: 34px;
  background: var(--border);
}
.status__steps {
  display: flex;
  align-items: center;
  gap: 20px;
}
.status__step {
  display: flex;
  align-items: center;
  gap: 7px;
}
.status__step-done {
  color: var(--win);
}
.status__step-dot {
  width: 15px;
  height: 15px;
  border-radius: 50%;
  background: var(--text-muted);
}
.status__step-dot--next {
  background: var(--blade);
}
.status__step-label {
  font-family: var(--font-cn);
  font-size: 12px;
  color: var(--text-muted);
}
.status__step-label--active {
  font-weight: 500;
  color: var(--text-secondary);
}
.status__flex {
  flex: 1;
}
.status__timer {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 16px;
  border-radius: 12px;
  background: var(--bg-elevated);
}
.status__timer-label {
  font-family: var(--font-cn);
  font-size: 11px;
  color: var(--text-muted);
}
.status__timer-value {
  font-family: var(--font-body);
  font-size: 22px;
  font-weight: 700;
  color: var(--text-primary);
}
.status__timer-unit {
  font-family: var(--font-cn);
  font-size: 11px;
  color: var(--text-secondary);
}

/* ---------- TeamsRow ---------- */
.teams {
  flex: 1;
  min-height: 0;
  display: flex;
  gap: 16px;
}

/* ---------- BottomRow ---------- */
.bottom {
  flex: none;
  min-width: 0;
  display: flex;
  gap: 16px;
}
.compose {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px 18px;
  border-radius: var(--r-xl);
  background: var(--glass);
  border: 1px solid var(--border);
}
.compose__head {
  display: flex;
  align-items: center;
}
.compose__title {
  font-family: var(--font-cn);
  font-size: 14px;
  font-weight: 700;
  color: var(--text-primary);
}
.compose__flex {
  flex: 1;
}
.compose__sub {
  font-family: var(--font-cn);
  font-size: 11px;
  color: var(--text-muted);
}
.compose__damage {
  display: flex;
  gap: 16px;
}
.damage {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.damage__top {
  display: flex;
  align-items: flex-end;
  gap: 4px;
}
.damage__pct {
  font-family: var(--font-body);
  font-size: 20px;
  font-weight: 700;
}
.damage__label {
  font-family: var(--font-cn);
  font-size: 11px;
  color: var(--text-muted);
}
.damage__bar {
  width: 64px;
  height: 5px;
  border-radius: 3px;
  background: var(--bg-hover);
  overflow: hidden;
}
.damage__fill {
  display: block;
  height: 5px;
  border-radius: 3px;
}
.compose__metrics {
  display: flex;
  gap: 10px;
}
.metric {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 12px;
  border-radius: 10px;
  background: var(--bg-elevated);
}
.metric__label {
  font-family: var(--font-cn);
  font-size: 11px;
  color: var(--text-muted);
}
.metric__flex {
  flex: 1;
}
.metric__value {
  font-family: var(--font-cn);
  font-size: 12px;
  font-weight: 600;
}
.metric__value--win {
  color: var(--win);
}
.metric__value--blade {
  color: var(--blade-strong);
}
.metric__value--gold {
  color: var(--blade-gold);
}

.predict {
  flex: none;
  width: 400px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px 18px;
  border-radius: var(--r-xl);
  background: var(--glass);
  border: 1px solid var(--border);
}
.predict__head {
  display: flex;
  align-items: center;
}
.predict__title {
  font-family: var(--font-cn);
  font-size: 14px;
  font-weight: 700;
  color: var(--text-primary);
}
.predict__flex {
  flex: 1;
}
.predict__sub {
  font-family: var(--font-cn);
  font-size: 11px;
  color: var(--text-muted);
}
.predict__bar {
  display: flex;
  height: 36px;
  border-radius: 10px;
  overflow: hidden;
}
.predict__share {
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: var(--font-body);
  font-size: 14px;
  font-weight: 700;
  color: #fff;
}
.predict__share--blue {
  background: var(--blade);
}
.predict__share--red {
  background: #b03a4a;
}
.predict__labels {
  display: flex;
  align-items: center;
}
.predict__left {
  font-family: var(--font-cn);
  font-size: 11px;
  color: var(--blade-strong);
}
.predict__right {
  font-family: var(--font-cn);
  font-size: 11px;
  color: var(--loss);
}
</style>

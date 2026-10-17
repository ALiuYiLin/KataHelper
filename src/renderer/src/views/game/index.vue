<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import AppIcon from '@renderer/components/AppIcon.vue'
import type { Game } from '@renderer/types/match'
import { useConfigStore } from '@renderer/store/config'
import { useSummonerStore } from '@renderer/store/summoner'
import TeamColumn from './TeamColumn.vue'
import { devSessionFromGame } from './devSession'
import { PHASE_STEPS } from './mock'
import { useChampSelect } from './useChampSelect'

/** 悬浮小窗（设计稿 cffUE / Nnhun）：窗口由主进程建，这里只管开关 */
async function openOverlay(): Promise<void> {
  await window.api.overlayToggle()
}

/**
 * 选人会话 / 双方玩家 / 我的选择 / 推荐符文 / 常用出装 / 自动接受
 * 全部来自真实 LCU 数据，见 ./useChampSelect.ts。
 */
const {
  status,
  phaseChip,
  timerText,
  activeStep,
  queueLabel,
  queueSub,
  composition,
  prediction,
  blueTeam,
  redTeam,
  banTotal,
  autoAccept,
  autoAcceptMessage,
  autoAcceptFailed,
  useSessionPreview
} = useChampSelect()

/*
 * DEV 预览通道（`KATA_DEV_PREVIEW=1` 时生效）：
 * 战绩页每行会出现「用这局看对局助手」，跳过来时带 `?preview=<gameId>`；
 * 这里把那一局的 10 个人当成「正在选人」注入，页面其余逻辑全部照真实路径跑。
 * 生产环境（没开这个环境变量）整段是空操作。
 */
const route = useRoute()
const configStore = useConfigStore()
const summonerStore = useSummonerStore()
const devPreviewId = ref(0)
const devPreviewError = ref('')

onMounted(async () => {
  const flags = await window.api.devFlags().catch(() => ({ preview: false }))
  if (!flags?.preview) return
  const gameId = Number(route.query.preview ?? 0)
  if (!gameId) return
  devPreviewId.value = gameId
  try {
    const response = await window.api.requestRaw({
      baseURL: `https://127.0.0.1:${configStore.appPort.value}`,
      auth: { username: 'riot', password: configStore.remotingAuthToken.value as string },
      url: `/lol-match-history/v1/games/${gameId}`,
      method: 'get'
    })
    const game = response.data as Game | null
    if (!game) {
      devPreviewError.value = `拿不到对局 ${gameId}（HTTP ${response.status}）`
      return
    }
    // SGP 要用平台（国服 HN1 等）才能选主机；对局记录里带 platformId，先写进 store
    if (game.platformId) configStore.platformId.value = String(game.platformId)
    const myPuuid = String(summonerStore.profile?.puuid ?? '')
    await useSessionPreview(devSessionFromGame(game, myPuuid))
  } catch (error) {
    devPreviewError.value = (error as Error).message
  }
})

/** 自动接受开关：只存本地状态（不落盘），打开后轮询 ready-check 并自动同意 */
const AUTO_ACCEPT_HINT = '开启后会自动接受对局'

const emptyIcon = computed(() => {
  if (status.value === 'offline') return 'server'
  return 'swords'
})

const emptyTitle = computed(() => {
  if (status.value === 'loading') return '正在读取选人会话…'
  if (status.value === 'offline') return '未连接客户端'
  return '当前不在选人阶段'
})

const emptySub = computed(() => {
  if (status.value === 'loading') return '正在读取 LCU 选人会话（/lol-champ-select/v1/session）'
  if (status.value === 'offline') return '请先启动英雄联盟客户端，并在「连接」页完成连接'
  return '进入禁用/选用英雄阶段后，这里会显示双方阵容、我的选择、推荐符文与常用出装'
})

/** 阵容分析里三项能力的配色 */
const metricTone: Record<string, string> = {
  win: 'metric__value--win',
  blade: 'metric__value--blade',
  gold: 'metric__value--gold'
}
</script>

<template>
  <div class="page">
    <!-- 顶栏：布局层已经提供 TopBar，设计稿 TopBar 里的阶段胶囊与自动接受开关放在页面内容顶部 -->
    <div class="topline">
      <div class="topline__phase">
        <span class="topline__pulse" />
        <span class="topline__phase-text">{{ phaseChip }}</span>
      </div>
      <span class="topline__flex" />
      <!-- 悬浮小窗（设计稿 cffUE / Nnhun）：440 宽、置顶、盖在客户端上 -->
      <button
        class="topline__overlay"
        type="button"
        title="打开悬浮小窗（符文推荐 / 推荐出装）"
        @click="openOverlay">
        <AppIcon name="external-link" :size="12" />
        <span>悬浮小窗</span>
      </button>
      <div class="topline__auto" :title="AUTO_ACCEPT_HINT">
        <span class="topline__auto-label">自动接受对局</span>
        <span class="topline__auto-hint">{{ AUTO_ACCEPT_HINT }}</span>
        <span
          class="topline__knob"
          :class="{ 'topline__knob--on': autoAccept }"
          role="switch"
          :aria-checked="autoAccept"
          :aria-label="AUTO_ACCEPT_HINT"
          @click="autoAccept = !autoAccept">
          <span class="topline__knob-dot" />
        </span>
        <span class="topline__auto-state">{{ autoAccept ? '开' : '关' }}</span>
        <span
          v-if="autoAcceptMessage"
          class="topline__auto-msg"
          :class="autoAcceptFailed ? 'topline__auto-msg--error' : 'topline__auto-msg--done'">
          {{ autoAcceptMessage }}
        </span>
      </div>
    </div>

    <!-- 不在选人阶段（LCU 返回 404）：只显示空状态，不显示任何假的对局 -->
    <section v-if="status !== 'active'" class="empty">
      <span class="empty__icon">
        <AppIcon :name="emptyIcon" :size="28" />
      </span>
      <span class="empty__title">{{ emptyTitle }}</span>
      <span class="empty__sub">{{ emptySub }}</span>
    </section>

    <template v-else>
      <!-- MatchStatus -->
      <section class="status">
        <div class="status__queue">
          <span class="status__queue-name">{{ queueLabel }}</span>
          <span class="status__queue-sub">{{ queueSub }}</span>
        </div>
        <span class="status__vdiv" />
        <div class="status__steps">
          <div v-for="(step, index) in PHASE_STEPS" :key="step" class="status__step">
            <AppIcon
              v-if="index < activeStep"
              name="circle-check"
              :size="15"
              class="status__step-done" />
            <span
              v-else
              class="status__step-dot"
              :class="{ 'status__step-dot--next': index === activeStep }" />
            <span
              class="status__step-label"
              :class="{ 'status__step-label--active': index === activeStep }">
              {{ step }}
            </span>
          </div>
        </div>
        <span class="status__flex" />
        <div class="status__timer">
          <span class="status__timer-label">剩余</span>
          <span class="status__timer-value">{{ timerText }}</span>
          <span class="status__timer-unit">秒</span>
        </div>
      </section>

      <!-- TeamsRow：蓝色方 ｜ 红色方（设计稿 FdsFG 就两列；符文/出装在小窗里） -->
      <section class="teams">
        <TeamColumn :team="blueTeam" :ban-total="banTotal" />
        <TeamColumn :team="redTeam" :ban-total="banTotal" />
      </section>

      <!-- BottomRow -->
      <section class="bottom">
        <section class="compose">
          <header class="compose__head">
            <span class="compose__title">阵容分析</span>
            <span class="compose__flex" />
            <span class="compose__sub">{{ composition.sub }}</span>
          </header>
          <div class="compose__damage">
            <div v-for="row in composition.damage" :key="row.label" class="damage">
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
            <div v-for="metric in composition.metrics" :key="metric.label" class="metric">
              <span class="metric__label">{{ metric.label }}</span>
              <span class="metric__flex" />
              <span class="metric__value" :class="metricTone[metric.tone]">{{ metric.value }}</span>
            </div>
          </div>
        </section>

        <section class="predict">
          <header class="predict__head">
            <span class="predict__title">段位对比</span>
            <span class="predict__flex" />
            <span class="predict__sub">{{ prediction.sub }}</span>
          </header>
          <div class="predict__bar">
            <div class="predict__share predict__share--blue" :style="{ flex: prediction.blue }">
              <span>{{ prediction.blue }}%</span>
            </div>
            <div class="predict__share predict__share--red" :style="{ flex: prediction.red }">
              <span>{{ prediction.red }}%</span>
            </div>
          </div>
          <div class="predict__labels">
            <span class="predict__left">{{ prediction.left }}</span>
            <span class="predict__flex" />
            <span class="predict__right">{{ prediction.right }}</span>
          </div>
        </section>
      </section>
    </template>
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
.topline__overlay {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 26px;
  padding: 0 10px;
  margin-right: 10px;
  border-radius: var(--r-sm);
  border: 1px solid var(--border);
  background: var(--bg-panel);
  color: var(--text-secondary);
  font-family: var(--font-cn);
  font-size: 11px;
  cursor: pointer;
}
.topline__overlay:hover {
  border-color: var(--blade);
  color: var(--text-primary);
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
.topline__auto-hint {
  font-family: var(--font-cn);
  font-size: 11px;
  color: var(--text-muted);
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
.topline__auto-msg {
  font-family: var(--font-cn);
  font-size: 11px;
}
.topline__auto-msg--done {
  color: var(--win);
}
.topline__auto-msg--error {
  color: var(--loss);
}

/* ---------- 不在选人阶段的空状态 ---------- */
.empty {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 24px;
  border-radius: var(--r-xl);
  background: var(--glass);
  border: 1px solid var(--border);
}
.empty__icon {
  width: 56px;
  height: 56px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--blade-soft);
  color: var(--blade-strong);
}
.empty__title {
  font-family: var(--font-cn);
  font-size: 15px;
  font-weight: 700;
  color: var(--text-primary);
}
.empty__sub {
  max-width: 420px;
  text-align: center;
  font-family: var(--font-cn);
  font-size: 12px;
  color: var(--text-muted);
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
  display: grid;
  grid-template-columns: 1fr 1fr;
  /* 一列 5 张卡放不进可视高度，所以两列各自滚动（设计稿这屏也是这么处理的） */
  grid-template-rows: minmax(0, 1fr);
  gap: 16px;
}
.teams > :deep(.team) {
  min-height: 0;
  overflow-y: auto;
  padding-right: 4px;
}
.teams > :deep(.team)::-webkit-scrollbar {
  width: 4px;
}
.teams > :deep(.team)::-webkit-scrollbar-thumb {
  border-radius: 2px;
  background: var(--border-strong);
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

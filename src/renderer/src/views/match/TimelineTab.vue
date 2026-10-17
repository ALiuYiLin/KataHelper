<script setup lang="ts">
/**
 * 「时间线」tab —— 设计稿 `gSxRz`（TabTimeline，324 高）。
 *
 * 左边是折线图（Head 20 + Plot 222 + Axis 12），右边 200 宽的 Side：
 * - **数据类型**：金币 / 补刀 / 经验 / 已造成英雄伤害 / 已承受伤害
 * - **显示**：团队合计 / 队伍平均
 *
 * 前三种数据类型来自 LCU `game-timelines` 的每分钟帧；
 * 后两种只有 **SGP 的 `damageStats`** 有 —— 没拉到时会提示并触发 `need-sgp`。
 */
import { computed, ref, watch } from 'vue'
import AppIcon from '@renderer/components/AppIcon.vue'
import StatusCard from '@renderer/components/ui/StatusCard.vue'
import MetricChart from './MetricChart.vue'
import type { MetricCurves, MetricKey } from './types'

const props = defineProps<{
  metricCurves: MetricCurves
  hasTimeline: boolean
  eventCount: number
  /** SGP 是否已拉到（决定伤害两项能不能画） */
  damageReady: boolean
}>()

const emit = defineEmits<{ reload: []; 'need-sgp': [] }>()

interface MetricOption {
  key: MetricKey
  label: string
  /** Head 标题 */
  title: string
  /** 需要 SGP 才有数据 */
  needsSgp?: boolean
}

const METRICS: MetricOption[] = [
  { key: 'gold', label: '金币', title: '金币曲线（团队总金币）' },
  { key: 'cs', label: '补刀', title: '补刀曲线（团队总补刀）' },
  { key: 'xp', label: '经验', title: '经验曲线（团队总经验）' },
  {
    key: 'damageDealt',
    label: '已造成英雄伤害',
    title: '已造成英雄伤害（团队合计）',
    needsSgp: true
  },
  {
    key: 'damageTaken',
    label: '已承受伤害',
    title: '已承受伤害（团队合计）',
    needsSgp: true
  }
]

const metric = ref<MetricKey>('gold')
const averaged = ref(false)

const active = computed<MetricOption>(() => METRICS.find((item) => item.key === metric.value) ?? METRICS[0])
const points = computed(() => props.metricCurves[metric.value] ?? [])

/** 选了需要 SGP 的项目但还没有数据 → 让父组件去拉一次 */
function selectMetric(option: MetricOption): void {
  metric.value = option.key
  if (option.needsSgp && !props.damageReady) emit('need-sgp')
}

const emptySub = computed(
  () =>
    'LCU 的时间线接口（game-timelines）没有返回这一局的数据，曲线和事件流都依赖它。' +
    `这一局一共拿到 ${props.eventCount} 个事件。`
)

const needsSgpHint = computed(
  () => active.value.needsSgp && !props.damageReady && points.value.length === 0
)

watch(
  () => props.damageReady,
  (ready) => {
    // SGP 拉回来之后，伤害曲线会自动出现（computed 依赖 metricCurves）
    if (ready && active.value.needsSgp) metric.value = active.value.key
  }
)
</script>

<template>
  <div class="timeline">
    <template v-if="hasTimeline">
      <div class="timeline__body">
        <MetricChart
          :points="points"
          :title="active.title"
          :averaged="averaged"
          :height="222" />

        <aside class="side">
          <span class="side__label">数据类型</span>
          <button
            v-for="option in METRICS"
            :key="option.key"
            class="side__row"
            :class="{ 'side__row--active': option.key === metric }"
            type="button"
            @click="selectMetric(option)">
            <span class="side__text">{{ option.label }}</span>
            <span v-if="option.needsSgp && !damageReady" class="side__tag">SGP</span>
            <AppIcon v-if="option.key === metric" name="check" :size="11" />
          </button>

          <span class="side__label side__label--gap">显示</span>
          <button
            class="side__row"
            :class="{ 'side__row--active': !averaged }"
            type="button"
            @click="averaged = false">
            <span class="side__box" :class="{ 'side__box--on': !averaged }">
              <AppIcon v-if="!averaged" name="check" :size="9" />
            </span>
            <span class="side__text">团队合计</span>
          </button>
          <button
            class="side__row"
            :class="{ 'side__row--active': averaged }"
            type="button"
            @click="averaged = true">
            <span class="side__box" :class="{ 'side__box--on': averaged }">
              <AppIcon v-if="averaged" name="check" :size="9" />
            </span>
            <span class="side__text">队伍平均</span>
          </button>

          <p v-if="needsSgpHint" class="side__hint">
            这两项伤害数据来自 SGP（LCU 的时间线里没有），点一下会去拉一次。
          </p>
        </aside>
      </div>
    </template>

    <StatusCard
      v-else
      state="empty"
      title="这一局没有时间线数据"
      :sub="emptySub"
      @action="emit('reload')" />
  </div>
</template>

<style scoped>
.timeline {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-height: 0;
}
.timeline__body {
  display: flex;
  gap: 14px;
  min-width: 0;
}
.side {
  flex: none;
  width: 200px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.side__label {
  font-family: var(--font-cn);
  font-size: 10px;
  color: var(--text-muted);
  padding: 2px 6px;
}
.side__label--gap {
  margin-top: 8px;
}
.side__row {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 17px;
  padding: 0 6px;
  border-radius: var(--r-sm);
  background: transparent;
  border: none;
  cursor: pointer;
  text-align: left;
  color: var(--text-secondary);
}
.side__row:hover {
  background: var(--bg-hover);
}
.side__row--active {
  background: var(--bg-hover);
  color: var(--text-primary);
}
.side__text {
  flex: 1;
  font-family: var(--font-cn);
  font-size: 10.5px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.side__tag {
  flex: none;
  padding: 0 4px;
  border-radius: 4px;
  background: var(--blade-soft);
  color: var(--blade-strong);
  font-family: var(--font-body);
  font-size: 8.5px;
}
.side__box {
  flex: none;
  width: 13px;
  height: 13px;
  border-radius: 3px;
  border: 1px solid var(--border);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--blade-strong);
}
.side__box--on {
  border-color: var(--blade);
  background: var(--blade-soft);
}
.side__hint {
  margin-top: 8px;
  padding: 0 6px;
  font-family: var(--font-cn);
  font-size: 10px;
  line-height: 1.6;
  color: var(--text-muted);
}
</style>

<script setup lang="ts">
/**
 * 经济差曲线（设计稿 `GoldCurve`，帧 i2bLtq）。
 *
 * 数据是**真的**：来自 `GET /lol-match-history/v1/game-timelines/{gameId}` 的每分钟帧，
 * 把 10 个人的 `totalGold` 按阵营加起来做差（蓝色方 - 红色方）。
 * 拿不到时间线时 `points` 为空，这里只画空状态，由调用方的 StatusCard 兜底。
 */
import { computed } from 'vue'
import GlassCard from '@renderer/components/ui/GlassCard.vue'
import { groupNumber } from '@renderer/utils/format'
import type { GoldCurvePoint } from './types'

const props = withDefaults(
  defineProps<{
    points: GoldCurvePoint[]
    /** 绘图区高度，设计稿是 100（上下各一半） */
    plotHeight?: number
  }>(),
  { plotHeight: 100 }
)

const maxAbs = computed(() => Math.max(1, ...props.points.map((point) => Math.abs(point.diff))))

/** 柱子高度（px）：以全场最大差值为满格，负方保留 2px 底线（设计稿如此） */
const bars = computed(() =>
  props.points.map((point) => {
    const size = Math.max(
      2,
      Math.round((Math.abs(point.diff) / maxAbs.value) * (props.plotHeight / 2))
    )
    return {
      minute: point.minute,
      diff: point.diff,
      up: point.diff >= 0 ? size : 2,
      down: point.diff < 0 ? size : 2
    }
  })
)

const final = computed(() => props.points[props.points.length - 1]?.diff ?? 0)

const finalText = computed(() =>
  final.value > 0 ? `+${groupNumber(final.value)}` : groupNumber(final.value)
)

/** 横轴每 5 分钟一格（最后一格带“分”，和设计稿一致） */
const ticks = computed(() => {
  const maxMinute = props.points[props.points.length - 1]?.minute ?? 30
  const list: number[] = []
  for (let minute = 0; minute <= maxMinute; minute += 5) list.push(minute)
  if (!list.length) list.push(0)
  return list
})
</script>

<template>
  <GlassCard :padding="16" :gap="10" :radius="16">
    <template #header>
      <span class="curve__title">经济差曲线</span>
      <span class="curve__spacer" />
      <span class="curve__legend">
        <span class="curve__dot curve__dot--blue" />
        <span class="curve__legend-text">蓝色方</span>
      </span>
      <span class="curve__legend">
        <span class="curve__dot curve__dot--red" />
        <span class="curve__legend-text">红色方</span>
      </span>
      <span
        class="curve__final tnum"
        :class="final >= 0 ? 'curve__final--up' : 'curve__final--down'">
        {{ finalText }}
      </span>
    </template>

    <template v-if="points.length">
      <div class="curve__plot" :style="{ height: `${plotHeight}px` }">
        <div v-for="(bar, index) in bars" :key="index" class="curve__bar">
          <div class="curve__half curve__half--top">
            <span class="curve__fill curve__fill--up" :style="{ height: `${bar.up}px` }" />
          </div>
          <div class="curve__half">
            <span class="curve__fill curve__fill--down" :style="{ height: `${bar.down}px` }" />
          </div>
        </div>
      </div>
      <div class="curve__axis">
        <span v-for="(tick, index) in ticks" :key="tick" class="curve__tick tnum">
          {{ index === ticks.length - 1 ? `${tick} 分` : tick }}
        </span>
      </div>
    </template>
    <p v-else class="curve__empty">没有这一局的时间线数据</p>
  </GlassCard>
</template>

<style scoped>
.curve__title {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-primary);
}
.curve__spacer {
  flex: 1;
}
.curve__legend {
  display: flex;
  align-items: center;
  gap: 5px;
}
.curve__dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
}
.curve__dot--blue {
  background: var(--win);
}
.curve__dot--red {
  background: var(--loss);
}
.curve__legend-text {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.curve__final {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  font-weight: 700;
}
.curve__final--up {
  color: var(--win);
}
.curve__final--down {
  color: var(--loss);
}
.curve__plot {
  display: flex;
  align-items: center;
  gap: 3px;
}
.curve__bar {
  flex: 1;
  min-width: 0;
  height: 100%;
  display: flex;
  flex-direction: column;
}
.curve__half {
  height: 50%;
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
}
.curve__half--top {
  justify-content: flex-end;
}
.curve__fill {
  display: block;
  width: 100%;
  border-radius: 2px;
}
.curve__fill--up {
  background: var(--win);
  opacity: 0.92;
}
.curve__fill--down {
  background: var(--loss);
  opacity: 0.85;
}
.curve__axis {
  display: flex;
  justify-content: space-between;
}
.curve__tick {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.curve__empty {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
</style>

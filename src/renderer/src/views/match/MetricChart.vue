<script setup lang="ts">
/**
 * 时间线的折线图（设计稿 `gSxRz` 的 Chart：Head 20 + Plot 222 + Axis 12）。
 *
 * 用 SVG `path` 画两条线 + 面积填充（项目之前用的是分歧柱状图近似，这里是真折线）。
 * 坐标按值域归一，`preserveAspectRatio="none"` 拉伸到容器宽度；
 * 线宽用 `vector-effect: non-scaling-stroke` 保持 1.5px 不随拉伸变形。
 */
import { computed } from 'vue'
import { groupNumber } from '@renderer/utils/format'
import type { MetricPoint } from './types'

const props = withDefaults(
  defineProps<{
    points: MetricPoint[]
    /** Head 左侧标题，如「金币曲线（团队总金币）」 */
    title?: string
    /** 队均模式：把团队合计除以 5 */
    averaged?: boolean
    /** 图表高度（设计稿 222） */
    height?: number
  }>(),
  { title: '', averaged: false, height: 222 }
)

const VALUE_DIVISOR = 5
const VIEW_W = 1000
const VIEW_H = 100

const teamName = computed(() => (props.averaged ? '队伍平均' : '团队合计'))

/** 归一化后的点（按当前显示模式取值） */
const series = computed(() => {
  const divisor = props.averaged ? VALUE_DIVISOR : 1
  const list = props.points.map((point) => ({
    minute: point.minute,
    blue: point.blue / divisor,
    red: point.red / divisor
  }))
  const maxMinute = Math.max(1, ...list.map((item) => item.minute))
  const maxValue = Math.max(1, ...list.map((item) => Math.max(item.blue, item.red)))
  const minValue = 0
  const span = maxValue - minValue || 1
  const x = (minute: number): number => (minute / maxMinute) * VIEW_W
  const y = (value: number): number => VIEW_H - ((value - minValue) / span) * VIEW_H
  return {
    maxMinute,
    maxValue,
    list: list.map((item) => ({
      minute: item.minute,
      blue: item.blue,
      red: item.red,
      bx: x(item.minute),
      by: y(item.blue),
      rx: x(item.minute),
      ry: y(item.red)
    }))
  }
})

function linePath(key: 'b' | 'r'): string {
  const points = series.value.list
  if (!points.length) return ''
  return points
    .map(
      (item, index) =>
        `${index === 0 ? 'M' : 'L'}${item[`${key}x`].toFixed(1)},${item[`${key}y`].toFixed(1)}`
    )
    .join(' ')
}

function areaPath(key: 'b' | 'r'): string {
  const points = series.value.list
  if (!points.length) return ''
  const head = `M${points[0][`${key}x`].toFixed(1)},${VIEW_H}`
  const body = points
    .map((item) => `L${item[`${key}x`].toFixed(1)},${item[`${key}y`].toFixed(1)}`)
    .join(' ')
  const tail = `L${points[points.length - 1][`${key}x`].toFixed(1)},${VIEW_H} Z`
  return `${head} ${body} ${tail}`
}

/** 尾差值（相对当前显示模式） */
const diffText = computed(() => {
  const last = series.value.list[series.value.list.length - 1]
  if (!last) return ''
  const diff = Math.round(last.blue - last.red)
  return `${diff > 0 ? '+' : ''}${groupNumber(diff)}`
})

const diffTone = computed(() => {
  const last = series.value.list[series.value.list.length - 1]
  if (!last) return ''
  return last.blue >= last.red ? 'is-blue' : 'is-red'
})

/** x 轴刻度：0 / 5 / 10 … 到最后一分钟 */
const ticks = computed(() => {
  const maxMinute = series.value.maxMinute
  const step = maxMinute <= 20 ? 5 : 5
  const list: number[] = []
  for (let minute = 0; minute <= maxMinute; minute += step) list.push(minute)
  if (list[list.length - 1] !== maxMinute) list.push(maxMinute)
  return list
})
</script>

<template>
  <div class="chart" :style="{ '--plot-h': `${height}px` }">
    <header class="chart__head">
      <span v-if="title" class="chart__title">{{ title }}</span>
      <span class="chart__legend">
        <i class="dot dot--blue" />
        蓝色方
      </span>
      <span class="chart__legend">
        <i class="dot dot--red" />
        红色方
      </span>
      <span class="chart__team">{{ teamName }}</span>
      <span class="chart__diff tnum" :class="diffTone">{{ diffText }}</span>
    </header>

    <div v-if="series.list.length" class="chart__plot">
      <svg :viewBox="`0 0 ${VIEW_W} ${VIEW_H}`" preserveAspectRatio="none" class="chart__svg">
        <path :d="areaPath('b')" class="area area--blue" />
        <path :d="areaPath('r')" class="area area--red" />
        <path :d="linePath('b')" class="line line--blue" vector-effect="non-scaling-stroke" />
        <path :d="linePath('r')" class="line line--red" vector-effect="non-scaling-stroke" />
      </svg>
    </div>
    <div v-else class="chart__empty">没有这一项的数据</div>

    <div class="chart__axis">
      <span v-for="tick in ticks" :key="tick" class="tnum">{{ tick }}</span>
      <span class="chart__unit">分</span>
    </div>
  </div>
</template>

<style scoped>
.chart {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  flex: 1;
}
.chart__head {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 20px;
}
.chart__title {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-primary);
}
.chart__legend {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
}
.dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex: none;
}
.dot--blue {
  background: var(--badge-blue-fg);
}
.dot--red {
  background: var(--loss);
}
.chart__team {
  margin-left: auto;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.chart__diff {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  font-weight: 600;
}
.chart__diff.is-blue {
  color: var(--win);
}
.chart__diff.is-red {
  color: var(--loss);
}
.chart__plot {
  position: relative;
  height: var(--plot-h);
  border-radius: var(--r-md);
  background: linear-gradient(180deg, var(--bg-panel) 0%, transparent 100%);
  border: 1px solid var(--border);
  overflow: hidden;
}
.chart__svg {
  display: block;
  width: 100%;
  height: 100%;
}
.line {
  fill: none;
  stroke-width: 1.5;
  stroke-linejoin: round;
  stroke-linecap: round;
}
.line--blue {
  stroke: var(--badge-blue-fg);
}
.line--red {
  stroke: var(--loss);
}
.area {
  stroke: none;
  opacity: 0.16;
}
.area--blue {
  fill: var(--badge-blue-fg);
}
.area--red {
  fill: var(--loss);
}
.chart__empty {
  display: flex;
  align-items: center;
  justify-content: center;
  height: var(--plot-h);
  border: 1px dashed var(--border);
  border-radius: var(--r-md);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.chart__axis {
  display: flex;
  justify-content: space-between;
  height: 12px;
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.chart__unit {
  margin-left: 2px;
}
</style>

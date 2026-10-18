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
  /** 额外曲线（蓝/红队平均、选中玩家） */
  extraSeries?: { key: string; label: string; color: string; points: { minute: number; value: number }[] }[]
  /** 是否画蓝/红两条团队线（设计稿「显示」里的「团队合计」） */
  showTeams?: boolean
  }>(),
  { title: '', averaged: false, height: 222, extraSeries: () => [], showTeams: true }
)

const VALUE_DIVISOR = 5
const VIEW_W = 1000
const VIEW_H = 100
/** 设计稿 Plot 的 5 条网格线（在 0..VIEW_H 上的比例位置，源自 gSxRz 的 22.2/73.3/124.4/175.6/233.3） */
const GRID_LINES = [9, 30, 50, 71, 95]

const teamName = computed(() => (props.averaged ? '队伍平均' : '团队合计'))

/**
 * 纵轴取值范围：**只看当前屏幕上真的画出来的那些序列**。
 *
 * 之前固定用蓝/红团队合计的 maxValue，于是「只勾两个玩家的伤害」时
 * 曲线会被压在底部（团队合计几万、单人几千）。
 * 现在把可见序列（团队线 / 队平均 / 玩家曲线）一起取最大值。
 */
const axisMaxValue = computed(() => {
  const values: number[] = []
  if (props.showTeams !== false) {
    const divisor = props.averaged ? VALUE_DIVISOR : 1
    for (const point of props.points) {
      values.push(point.blue / divisor, point.red / divisor)
    }
  }
  for (const extra of props.extraSeries ?? []) {
    for (const point of extra.points) values.push(point.value)
  }
  const max = Math.max(0, ...values)
  // 全 0（还没数据）时给个 1，避免除零
  return max > 0 ? max : 1
})

/** 归一化后的点（按当前显示模式取值） */
const series = computed(() => {
  const divisor = props.averaged ? VALUE_DIVISOR : 1
  const list = props.points.map((point) => ({
    minute: point.minute,
    blue: point.blue / divisor,
    red: point.red / divisor
  }))
  const maxMinute = Math.max(1, ...list.map((item) => item.minute))
  const maxValue = axisMaxValue.value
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

/**
 * 额外曲线（队平均 / 玩家）的折线 path。
 * 用的比例尺与蓝/红主线一致：取 series 里的 maxValue 与 x 轴最大分钟。
 */
function extraPath(points: { minute: number; value: number }[]): string {
  if (!points.length) return ''
  const maxMinute = Math.max(1, series.value.maxMinute)
  const maxValue = Math.max(1, axisMaxValue.value)
  return points
    .map((point, index) => {
      const x = (Math.min(point.minute, maxMinute) / maxMinute) * VIEW_W
      const y = VIEW_H - (Math.max(0, point.value) / maxValue) * VIEW_H
      return `${index === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`
    })
    .join(' ')
}

/** 线端圆点坐标（取最后一个点） */
function endPoint(key: 'b' | 'r'): { x: number; y: number } {
  const points = series.value.list
  if (!points.length) return { x: 0, y: 0 }
  const last = points[points.length - 1]
  return key === 'b' ? { x: last.bx, y: last.by } : { x: last.rx, y: last.ry }
}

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
        <!-- 设计稿 Plot：5 条横向网格线（#212A38 / opacity .55） -->
        <line
          v-for="grid in GRID_LINES"
          :key="grid"
          :x1="0"
          :y1="grid"
          :x2="VIEW_W"
          :y2="grid"
          class="grid-line"
          vector-effect="non-scaling-stroke" />
        <template v-if="showTeams">
          <path :d="areaPath('b')" class="area area--blue" />
          <path :d="areaPath('r')" class="area area--red" />
        </template>
        <template v-if="showTeams">
          <path :d="linePath('b')" class="line line--blue" vector-effect="non-scaling-stroke" />
          <path :d="linePath('r')" class="line line--red" vector-effect="non-scaling-stroke" />
        </template>
        <!-- 「显示」里勾选的队平均 / 玩家曲线 -->
        <path
          v-for="extra in extraSeries"
          :key="extra.key"
          :d="extraPath(extra.points)"
          class="line line--extra"
          :style="{ stroke: extra.color }"
          vector-effect="non-scaling-stroke" />
        <!-- 设计稿：线端各有一个 11.1px 圆点（带底色描边） -->
        <circle :cx="endPoint('b').x" :cy="endPoint('b').y" r="5.5" class="end-dot end-dot--blue" />
        <circle :cx="endPoint('r').x" :cy="endPoint('r').y" r="5.5" class="end-dot end-dot--red" />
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
/* 设计稿 gSxRz Chart：底色 #1A2230 + 1.1px 描边 + 圆角 11.1 + 内距 13.3/15.6 + gap 8.9 */
.chart {
  display: flex;
  flex-direction: column;
  gap: 8.9px;
  min-width: 0;
  padding: 13.3px 15.6px;
  border-radius: 11.1px;
  background: #1a2230;
  border: 1px solid #212a38;
  flex: 1;
}
.chart__head {
  display: flex;
  align-items: center;
  gap: 8.9px;
  /* 设计稿 Head 22.2 */
  height: 22.2px;
}
.chart__title {
  font-family: var(--font-cn);
  /* 设计稿 Title 是 fs-sm(14) semibold */
  font-size: var(--fs-sm);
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
  /* 设计稿图例点 7.8 */
  width: 7.8px;
  height: 7.8px;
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
  /* 设计稿 Final 是 fs-base(16) bold（原实现是 fs-xs 的灰字） */
  font-size: var(--fs-base);
  font-weight: 700;
  color: var(--text-muted);
}
/* 设计稿 Final：fs-base bold，颜色跟着领先方走（蓝 #35C08A / 红 #E05568） */
.chart__diff {
  font-family: var(--font-body);
  font-size: var(--fs-base);
  font-weight: 700;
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
.grid-line {
  stroke: #212a38;
  stroke-width: 1;
  opacity: 0.55;
}

/* 设计稿线端圆点：11.1 直径 + 底色描边 */
.end-dot {
  stroke: #12161f;
  stroke-width: 1.5;
}

.end-dot--blue {
  fill: var(--badge-blue-fg);
}

.end-dot--red {
  fill: var(--loss);
}

.line--extra {
  fill: none;
  stroke-width: 1.6;
  stroke-dasharray: 4 3;
  opacity: 0.9;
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

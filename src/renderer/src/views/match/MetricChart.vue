<script setup lang="ts">
/**
 * 时间线的折线图（设计稿 `gSxRz` 的 Chart）。
 *
 * ## 为什么改用 ECharts
 *
 * 之前是手写 SVG：`preserveAspectRatio="none"` + `vector-effect` 撑满容器，
 * 曲线在横向拉伸时会变形，且没有 tooltip / 交互 / 平滑。
 * 现在用 ECharts（**SVG renderer**，所以 DOM 里仍是 `<svg>`，对差器与探针照常能测），
 * 保留原来的 props 契约（points / extraSeries / showTeams / height / averaged / title）。
 *
 * ## 纵轴口径
 *
 * `axisMax` 取**当前可见序列**的最大值（团队线 / 队平均 / 玩家曲线），
 * 所以「只勾两名玩家的伤害」时纵轴就是这两人伤害的最大值，不会被团队合计压扁。
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { init, use } from 'echarts/core'
import { LineChart } from 'echarts/charts'
import { GridComponent, TooltipComponent } from 'echarts/components'
import { SVGRenderer } from 'echarts/renderers'
import type { ECharts } from 'echarts/core'
import { groupNumber } from '@renderer/utils/format'
import type { MetricPoint } from './types'

use([LineChart, GridComponent, TooltipComponent, SVGRenderer])

const props = withDefaults(
  defineProps<{
    points: MetricPoint[]
    /** Head 左侧标题，如「金币曲线（团队总金币）」 */
    title?: string
    /** 队均模式：把团队合计除以 5 */
    averaged?: boolean
    /** 图表高度（设计稿 Plot 247） */
    height?: number
    /** 额外曲线（蓝/红队平均、选中玩家） */
    extraSeries?: { key: string; label: string; color: string; points: { minute: number; value: number }[] }[]
    /** 是否画蓝/红两条团队线（设计稿「显示」里的「团队合计」） */
    showTeams?: boolean
  }>(),
  { title: '', averaged: false, height: 247, extraSeries: () => [], showTeams: true }
)

const VALUE_DIVISOR = 5

const host = ref<HTMLDivElement | null>(null)
let chart: ECharts | null = null

const teamName = computed(() => (props.averaged ? '队伍平均' : '团队合计'))

/** 团队两条线的数据（队均模式下除以 5） */
const teamSeries = computed(() => {
  const divisor = props.averaged ? VALUE_DIVISOR : 1
  return props.points.map((point) => ({
    minute: point.minute,
    blue: point.blue / divisor,
    red: point.red / divisor
  }))
})

/**
 * 纵轴最大值：**只看当前画出来的序列**。
 * 之前固定用团队合计，导致选两名玩家时曲线被压扁。
 */
const axisMax = computed(() => {
  const values: number[] = []
  if (props.showTeams !== false) {
    for (const point of teamSeries.value) values.push(point.blue, point.red)
  }
  for (const extra of props.extraSeries ?? []) {
    for (const point of extra.points) values.push(point.value)
  }
  const max = Math.max(0, ...values)
  return max > 0 ? max : 1
})

const minutes = computed(() => {
  const list = teamSeries.value.map((point) => point.minute)
  if (list.length) return list
  const extra = props.extraSeries?.[0]?.points ?? []
  return extra.map((point) => point.minute)
})

const hasData = computed(() => minutes.value.length > 0)

/** x 轴刻度：0 / 5 / 10 … 到最后一分钟（设计稿 gSxRz 是 0…30 分） */
const ticks = computed(() => {
  const maxMinute = minutes.value[minutes.value.length - 1] ?? 0
  const list: number[] = []
  for (let minute = 0; minute <= maxMinute; minute += 5) list.push(minute)
  if (list[list.length - 1] !== maxMinute) list.push(maxMinute)
  return list
})

const diffText = computed(() => {
  const list = teamSeries.value
  const last = list[list.length - 1]
  if (!last) return ''
  const diff = Math.round(last.blue - last.red)
  return `${diff > 0 ? '+' : ''}${groupNumber(diff)}`
})

const diffTone = computed(() => {
  const list = teamSeries.value
  const last = list[list.length - 1]
  if (!last) return ''
  return last.blue >= last.red ? 'is-blue' : 'is-red'
})

/** ECharts 配置：团队两条（面积 + 线）+ 额外曲线（虚线） */
const option = computed(() => {
  const series: Record<string, unknown>[] = []
  if (props.showTeams !== false) {
    series.push(
      {
        name: '蓝色方',
        type: 'line',
        smooth: 0.25,
        showSymbol: false,
        // 面积用显式半透明队伍色；蓝红叠加时不会糊成一片灰
        areaStyle: { color: 'rgba(53, 192, 138, 0.16)' },
        lineStyle: { width: 2.8 },
        itemStyle: { color: '#35c08a' },
        data: teamSeries.value.map((point) => point.blue)
      },
      {
        name: '红色方',
        type: 'line',
        smooth: 0.25,
        showSymbol: false,
        areaStyle: { color: 'rgba(224, 85, 104, 0.16)' },
        lineStyle: { width: 2.8, color: '#e05568' },
        itemStyle: { color: '#e05568' },
        data: teamSeries.value.map((point) => point.red)
      }
    )
  }
  for (const extra of props.extraSeries ?? []) {
    series.push({
      name: extra.label,
      type: 'line',
      smooth: 0.25,
      showSymbol: false,
      lineStyle: { width: 1.6, type: 'dashed', color: extra.color },
      itemStyle: { color: extra.color },
      data: minutes.value.map((minute) => {
        const hit = extra.points.find((point) => point.minute === minute)
        return hit ? hit.value : null
      })
    })
  }
  return {
    animation: false,
    grid: { left: 0, right: 2, top: 4, bottom: 0, containLabel: false },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: minutes.value.map((minute) => String(minute)),
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { show: false }
    },
    yAxis: {
      type: 'value',
      min: 0,
      max: axisMax.value,
      splitNumber: 4,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { show: false },
      splitLine: { lineStyle: { color: '#212a38', opacity: 0.55 } }
    },
    tooltip: {
      trigger: 'axis',
      backgroundColor: '#12161f',
      borderColor: '#212a38',
      textStyle: { color: '#e9eef7', fontSize: 12 },
      axisPointer: { type: 'line', lineStyle: { color: '#5e6b80' } },
      valueFormatter: (value: unknown) =>
        typeof value === 'number' ? groupNumber(Math.round(value)) : String(value ?? '')
    },
    series
  }
})

function render(): void {
  if (!chart) return
  chart.setOption(option.value, true)
}

let observer: ResizeObserver | null = null

/**
 * 拿到可用的图表实例：
 * - 没实例 → init
 * - 实例绑的是**别的 DOM**（v-if / 重挂载后）→ dispose 后重建
 * 这就是「切换数据类型多次后不出线」的根因修复。
 */
function ensureChart(): ECharts | null {
  if (!host.value) return null
  if (chart && chart.getDom() !== host.value) {
    chart.dispose()
    chart = null
  }
  if (!chart) {
    chart = init(host.value, undefined, { renderer: 'svg', height: props.height })
  }
  return chart
}

onMounted(() => {
  ensureChart()
  render()
  // 跟随容器宽度：不传参数，ECharts 会重新读容器的宽高
  observer = new ResizeObserver(() => {
    chart?.resize()
  })
  if (host.value) observer.observe(host.value)
  window.addEventListener('resize', onWindowResize)
})

function onWindowResize(): void {
  chart?.resize()
  render()
}

watch([option, () => props.height, () => host.value], () => {
  if (!ensureChart()) return
  chart?.resize()
  render()
})

onBeforeUnmount(() => {
  observer?.disconnect()
  observer = null
  window.removeEventListener('resize', onWindowResize)
  chart?.dispose()
  chart = null
})

/** 固定的坐标系高度（供模板撑开容器，避免 init 时高度为 0） */
const plotHeight = computed(() => `${props.height}px`)
</script>

<template>
  <div class="chart">
    <header class="chart__head">
      <span v-if="title" class="chart__title">{{ title }}</span>
      <!-- 团队线关掉后，图例与差值也一起隐藏（它们都只对团队合计有意义） -->
      <template v-if="showTeams">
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
      </template>
    </header>

    <!-- 容器必须一直在：之前用 v-if 会在切到没数据的指标时卸载，
         而 ECharts 实例仍指向旧节点，切回来就什么都画不出来 -->
    <div class="chart__plot-wrap" :style="{ height: plotHeight }">
      <div ref="host" class="chart__plot" />
      <div v-if="!hasData" class="chart__empty">没有这一项的数据</div>
    </div>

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
  /* 关键：.timeline__body 是 flex 行，不写 flex:1 时卡片只有内容宽度（右侧留一大片空白） */
  flex: 1 1 auto;
  gap: 8.9px;
  min-width: 0;
  padding: 13.3px 15.6px;
  border-radius: 11.1px;
  background: #1a2230;
  border: 1px solid #212a38;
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
  color: var(--text-muted);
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
  /* 设计稿 Final 是 fs-base(16) bold */
  font-size: var(--fs-base);
  font-weight: 700;
  color: var(--text-muted);
}
/* 设计稿 Final：颜色跟领先方走（蓝 #35C08A / 红 #E05568） */
.chart__diff.is-blue {
  color: var(--win);
}
.chart__diff.is-red {
  color: var(--loss);
}
.chart__diff {
  font-family: var(--font-body);
  font-size: var(--fs-base);
  font-weight: 700;
}
.chart__plot-wrap {
  position: relative;
  width: 100%;
  min-width: 0;
}

.chart__plot {
  width: 100%;
  height: 100%;
}
.chart__empty {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 120px;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.chart__axis {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 17.8px;
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.chart__unit {
  margin-left: 4px;
}
</style>

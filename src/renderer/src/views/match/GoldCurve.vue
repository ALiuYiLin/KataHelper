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
      <span class="curve__title font-cjk text-xs font-semibold text-foreground">经济差曲线</span>
      <span class="curve__spacer flex-1" />
      <span class="curve__legend flex items-center gap-[5px]">
        <span class="curve__dot curve__dot--blue size-[7px] rounded-full bg-win" />
        <span class="curve__legend-text font-cjk text-xs text-subtle">蓝色方</span>
      </span>
      <span class="curve__legend flex items-center gap-[5px]">
        <span class="curve__dot curve__dot--red size-[7px] rounded-full bg-loss" />
        <span class="curve__legend-text font-cjk text-xs text-subtle">红色方</span>
      </span>
      <span
        class="curve__final tnum font-sans text-xs font-bold"
        :class="
          final >= 0
            ? 'curve__final--up text-win'
            : 'curve__final--down text-loss'
        ">
        {{ finalText }}
      </span>
    </template>

    <template v-if="points.length">
      <div class="curve__plot flex items-center gap-[3px]" :style="{ height: `${plotHeight}px` }">
        <div v-for="(bar, index) in bars" :key="index" class="curve__bar flex h-full min-w-0 flex-1 flex-col">
          <div class="curve__half curve__half--top flex h-1/2 flex-col justify-end">
            <span
              class="curve__fill curve__fill--up block w-full rounded-[2px] bg-win opacity-[0.92]"
              :style="{ height: `${bar.up}px` }" />
          </div>
          <div class="curve__half flex h-1/2 flex-col justify-start">
            <span
              class="curve__fill curve__fill--down block w-full rounded-[2px] bg-loss opacity-[0.85]"
              :style="{ height: `${bar.down}px` }" />
          </div>
        </div>
      </div>
      <div class="curve__axis flex justify-between">
        <span v-for="(tick, index) in ticks" :key="tick" class="curve__tick tnum font-sans text-xs text-subtle">
          {{ index === ticks.length - 1 ? `${tick} 分` : tick }}
        </span>
      </div>
    </template>
    <p v-else class="curve__empty font-cjk text-xs text-subtle">没有这一局的时间线数据</p>
  </GlassCard>
</template>

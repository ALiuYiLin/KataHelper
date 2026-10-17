<script setup lang="ts">
import type { MiniBar } from './types'

/** 迷你柱状图（设计稿「近 7 日 LP 变化」） */
withDefaults(
  defineProps<{
    bars: MiniBar[]
    height?: number
    showLabels?: boolean
  }>(),
  { height: 86, showLabels: true }
)
</script>

<template>
  <div class="chart">
    <div class="chart__bars" :style="{ height: `${height}px` }">
      <div
        v-for="(bar, index) in bars"
        :key="index"
        class="chart__bar"
        :class="`chart__bar--${bar.tone ?? 'win'}`"
        :style="{ height: `${Math.max(4, Math.min(100, bar.height))}%` }" />
    </div>
    <div v-if="showLabels" class="chart__labels">
      <span v-for="(bar, index) in bars" :key="index" class="chart__label">
        {{ bar.label ?? '' }}
      </span>
    </div>
  </div>
</template>

<style scoped>
.chart {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.chart__bars {
  display: flex;
  align-items: flex-end;
  gap: 6px;
}
.chart__bar {
  flex: 1;
  border-radius: 4px;
}
.chart__bar--win {
  background: var(--win);
  opacity: 0.75;
}
.chart__bar--loss {
  background: var(--loss);
  opacity: 0.75;
}
.chart__bar--accent {
  background: var(--blade);
}
.chart__labels {
  display: flex;
  gap: 6px;
}
.chart__label {
  flex: 1;
  text-align: center;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
</style>

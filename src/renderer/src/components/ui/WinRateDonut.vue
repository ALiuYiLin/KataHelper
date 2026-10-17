<script setup lang="ts">
import { computed } from 'vue'

/** 胜率环形图（设计稿 Donut：76x76 轨道 + 进度 + 居中百分比） */
const props = withDefaults(
  defineProps<{
    percent: number
    size?: number
    tone?: 'win' | 'loss' | 'blade'
    label?: string
  }>(),
  { size: 76, tone: 'win' }
)

const stroke = computed(() => Math.max(6, Math.round(props.size * 0.105)))
const radius = computed(() => (props.size - stroke.value) / 2)
const circumference = computed(() => 2 * Math.PI * radius.value)
const dash = computed(() => {
  const pct = Math.min(100, Math.max(0, props.percent))
  return (pct / 100) * circumference.value
})
const color = computed(() =>
  props.tone === 'loss' ? 'var(--loss)' : props.tone === 'blade' ? 'var(--blade)' : 'var(--win)'
)
const center = computed(() => props.label ?? `${Math.round(props.percent)}%`)
</script>

<template>
  <div class="donut" :style="{ width: `${size}px`, height: `${size}px` }">
    <svg :width="size" :height="size" :viewBox="`0 0 ${size} ${size}`">
      <circle
        :cx="size / 2"
        :cy="size / 2"
        :r="radius"
        fill="none"
        stroke="var(--bg-hover)"
        :stroke-width="stroke" />
      <circle
        :cx="size / 2"
        :cy="size / 2"
        :r="radius"
        fill="none"
        :stroke="color"
        :stroke-width="stroke"
        stroke-linecap="round"
        :stroke-dasharray="`${dash} ${circumference}`"
        :transform="`rotate(-90 ${size / 2} ${size / 2})`" />
    </svg>
    <span class="donut__label tnum">{{ center }}</span>
  </div>
</template>

<style scoped>
.donut {
  position: relative;
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
}
.donut__label {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: var(--font-body);
  font-size: var(--fs-md);
  font-weight: 700;
  color: var(--text-primary);
}
</style>

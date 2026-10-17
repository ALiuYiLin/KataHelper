<script setup lang="ts">
import AppIcon from '@renderer/components/AppIcon.vue'

/** 统计卡（设计稿 StatCard 组件）：标签 / 大数字 + 涨跌 / 说明 */
withDefaults(
  defineProps<{
    label?: string
    value?: string | number
    delta?: string
    sub?: string
    deltaTone?: 'win' | 'loss' | 'muted'
    icon?: string
    width?: number | string
  }>(),
  { deltaTone: 'win' }
)
</script>

<template>
  <div
    class="stat"
    :style="width ? { width: typeof width === 'number' ? `${width}px` : width } : undefined">
    <div class="stat__label">
      <AppIcon v-if="icon" :name="icon" :size="12" />
      <span>{{ label }}</span>
    </div>
    <div class="stat__row">
      <span class="stat__value tnum">{{ value }}</span>
      <span v-if="delta" class="stat__delta" :class="`stat__delta--${deltaTone}`">{{ delta }}</span>
    </div>
    <span v-if="sub" class="stat__sub">{{ sub }}</span>
  </div>
</template>

<style scoped>
.stat {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 16px;
  border-radius: 16px;
  background: var(--bg-panel);
  border: 1px solid var(--border);
  min-width: 0;
}
.stat__label {
  display: flex;
  align-items: center;
  gap: 6px;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
}
.stat__row {
  display: flex;
  align-items: flex-end;
  gap: 6px;
}
.stat__value {
  font-family: var(--font-body);
  font-size: var(--fs-xl);
  font-weight: 700;
  line-height: 1;
  color: var(--text-primary);
}
.stat__delta {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  font-weight: 600;
}
.stat__delta--win {
  color: var(--win);
}
.stat__delta--loss {
  color: var(--loss);
}
.stat__delta--muted {
  color: var(--text-muted);
}
.stat__sub {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
</style>

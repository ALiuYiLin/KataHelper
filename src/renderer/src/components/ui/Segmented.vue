<script setup lang="ts">
/** 分段筛选器：设计稿 bg-panel 容器 + bg-hover 选中项 */
import AppIcon from '@renderer/components/AppIcon.vue'
import type { SegmentOption } from './types'

defineProps<{
  modelValue: string | number
  options: SegmentOption[]
}>()

defineEmits<{ 'update:modelValue': [string | number] }>()
</script>

<template>
  <div class="segmented">
    <button
      v-for="option in options"
      :key="option.value"
      class="segmented__item"
      :class="{ 'segmented__item--active': option.value === modelValue }"
      type="button"
      @click="$emit('update:modelValue', option.value)">
      <AppIcon v-if="option.icon" :name="option.icon" :size="14" class="segmented__icon" />
      <span>{{ option.label }}</span>
    </button>
  </div>
</template>

<style scoped>
.segmented {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 3px;
  border-radius: var(--r-md);
  background: var(--bg-panel);
  border: 1px solid var(--border);
}
.segmented__item {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 5px 12px;
  border-radius: var(--r-sm);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 400;
  color: var(--text-muted);
  transition:
    background 0.15s ease,
    color 0.15s ease;
}
.segmented__icon {
  flex: none;
  opacity: 0.85;
}
.segmented__item:hover {
  color: var(--text-secondary);
}
.segmented__item--active {
  background: var(--bg-hover);
  color: var(--text-primary);
  font-weight: 600;
}
</style>

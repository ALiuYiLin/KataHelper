<script setup lang="ts">
/**
 * 分段筛选器：设计稿 bg-panel 容器 + bg-hover 选中项。
 *
 * 样式已工具类化（原来是 40 行 scoped CSS），选中/未选中用 `cn()` 二选一 ——
 * 不能把两套颜色类同时挂在元素上：Tailwind 同类工具类的胜负取决于**生成顺序**，
 * 不取决于 class 属性里的先后（实测 `text-subtle` 赢过 `text-foreground`，选中项变灰）。
 *
 * `segmented__item` / `--active` / `__icon` 这些类名**必须留着**：
 * `design-parity.mjs` 的 tab 项和 `probes.ts` 的 `activeTab` 都靠它们定位。
 */
import AppIcon from '@renderer/components/AppIcon.vue'
import { cn } from '@renderer/lib/utils'
import type { SegmentOption } from './types'

defineProps<{
  modelValue: string | number
  options: SegmentOption[]
}>()

defineEmits<{ 'update:modelValue': [string | number] }>()

const ITEM_BASE =
  'segmented__item inline-flex items-center justify-center gap-[6px] rounded-sm px-3 py-[5px] font-cjk text-xs transition-colors'

function itemClass(active: boolean): string {
  return cn(
    ITEM_BASE,
    active
      ? 'segmented__item--active bg-hover font-semibold text-foreground'
      : 'font-normal text-subtle hover:text-muted-foreground'
  )
}
</script>

<template>
  <div class="segmented flex items-center gap-1 rounded-md border border-border bg-panel p-[3px]">
    <button
      v-for="option in options"
      :key="option.value"
      :class="itemClass(option.value === modelValue)"
      type="button"
      @click="$emit('update:modelValue', option.value)">
      <AppIcon
        v-if="option.icon"
        :name="option.icon"
        :size="14"
        class="segmented__icon flex-none opacity-85" />
      <span>{{ option.label }}</span>
    </button>
  </div>
</template>

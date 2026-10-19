<script setup lang="ts">
import AppIcon from '@renderer/components/AppIcon.vue'
import { cn } from '@renderer/lib/utils'

/** 小标签：图标 + 文案（区服 / 最近战绩 这类）。CSS 已全部工具类化，配色走设计 token。 */
withDefaults(
  defineProps<{
    icon?: string
    text?: string
    tone?: 'default' | 'blade' | 'win' | 'loss' | 'gold'
  }>(),
  { tone: 'default' }
)

const TONES: Record<string, string> = {
  default: 'bg-elevated text-muted-foreground',
  blade: 'bg-accent-soft text-accent-strong',
  win: 'bg-win-soft text-win',
  loss: 'bg-loss-soft text-loss',
  // 设计稿这里是字面量 #e8a93c1f（不是变量），照抄以免色差
  gold: 'bg-[#e8a93c1f] text-gold'
}
</script>

<template>
  <div
    class="chip"
    :class="cn('inline-flex items-center gap-[6px] rounded-sm px-[10px] py-[5px]', TONES[tone])">
    <AppIcon v-if="icon" :name="icon" :size="12" />
    <span v-if="text" class="chip__text font-cjk text-xs font-normal whitespace-nowrap">
      {{ text }}
    </span>
    <slot />
  </div>
</template>

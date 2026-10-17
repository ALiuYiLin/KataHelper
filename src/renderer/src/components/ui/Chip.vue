<script setup lang="ts">
import AppIcon from '@renderer/components/AppIcon.vue'

/** 小标签：图标 + 文案（区服 / 最近战绩 这类） */
withDefaults(
  defineProps<{
    icon?: string
    text?: string
    tone?: 'default' | 'blade' | 'win' | 'loss' | 'gold'
  }>(),
  { tone: 'default' }
)
</script>

<template>
  <div class="chip" :class="`chip--${tone}`">
    <AppIcon v-if="icon" :name="icon" :size="12" />
    <span v-if="text" class="chip__text">{{ text }}</span>
    <slot />
  </div>
</template>

<style scoped>
.chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border-radius: var(--r-sm);
  background: var(--bg-elevated);
  color: var(--text-secondary);
}
.chip__text {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 400;
  white-space: nowrap;
}
.chip--blade {
  background: var(--blade-soft);
  color: var(--blade-strong);
}
.chip--win {
  background: var(--win-soft);
  color: var(--win);
}
.chip--loss {
  background: var(--loss-soft);
  color: var(--loss);
}
.chip--gold {
  background: #e8a93c1f;
  color: var(--blade-gold);
}
</style>

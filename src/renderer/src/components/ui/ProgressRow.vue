<script setup lang="ts">
import Avatar from './Avatar.vue'

/** 常用英雄那种一行：头像 + 名字/场次 + 进度条 + 百分比 */
withDefaults(
  defineProps<{
    name: string
    initial?: string
    color?: string
    src?: string
    games?: number | string
    percent?: number
    tone?: 'win' | 'loss'
    size?: number
  }>(),
  { percent: 0, tone: 'win', size: 36 }
)
</script>

<template>
  <div class="prow">
    <Avatar :size="size" :initial="initial" :color="color" :src="src" :alt="name" />
    <div class="prow__info">
      <div class="prow__top">
        <span class="prow__name">{{ name }}</span>
        <span class="prow__spacer" />
        <span v-if="games !== undefined" class="prow__games tnum">{{ games }}</span>
      </div>
      <div class="prow__bar">
        <div
          class="prow__fill"
          :class="`prow__fill--${tone}`"
          :style="{ width: `${Math.min(100, percent)}%` }" />
      </div>
    </div>
    <span class="prow__pct tnum" :class="`prow__pct--${tone}`">{{ Math.round(percent) }}%</span>
  </div>
</template>

<style scoped>
.prow {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}
.prow__info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.prow__top {
  display: flex;
  align-items: center;
}
.prow__name {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.prow__spacer {
  flex: 1;
}
.prow__games {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
/* 设计稿里进度条固定 92px */
.prow__bar {
  width: 92px;
  height: 4px;
  border-radius: 2px;
  background: var(--bg-hover);
  overflow: hidden;
}
.prow__fill {
  height: 100%;
  border-radius: 2px;
}
.prow__fill--win {
  background: var(--win);
}
.prow__fill--loss {
  background: var(--loss);
}
.prow__pct {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  font-weight: 600;
}
.prow__pct--win {
  color: var(--win);
}
.prow__pct--loss {
  color: var(--loss);
}
</style>

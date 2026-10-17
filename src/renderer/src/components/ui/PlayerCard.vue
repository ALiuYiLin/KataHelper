<script setup lang="ts">
import Avatar from './Avatar.vue'

/** 队友 / 玩家卡片（设计稿 PlayerCard 组件） */
withDefaults(
  defineProps<{
    name: string
    rank?: string
    winRate?: string
    recent?: string
    initial?: string
    color?: string
    src?: string
    width?: number | string
  }>(),
  { width: 340 }
)
</script>

<template>
  <div class="player" :style="{ width: typeof width === 'number' ? `${width}px` : width }">
    <Avatar :size="40" :radius="11" :initial="initial" :color="color" :src="src" :alt="name" />
    <div class="player__info">
      <span class="player__name">{{ name }}</span>
      <span v-if="rank" class="player__rank">{{ rank }}</span>
    </div>
    <div class="player__tags">
      <span v-if="winRate" class="player__win">{{ winRate }}</span>
      <span v-if="recent" class="player__recent">{{ recent }}</span>
    </div>
  </div>
</template>

<style scoped>
.player {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px;
  border-radius: var(--r-lg);
  background: var(--bg-panel);
  border: 1px solid var(--border);
  min-width: 0;
}
.player__info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.player__name {
  font-family: var(--font-body);
  font-size: var(--fs-sm);
  font-weight: 600;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.player__rank {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
}
.player__tags {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 3px;
}
.player__win {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--win);
}
.player__recent {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
</style>

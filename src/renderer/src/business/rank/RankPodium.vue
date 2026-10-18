<script setup lang="ts">
/** 巅峰榜前三名（设计稿 Podium）：名次徽章 / 头像 / 段位 chip / LP / 胜率场次。 */
import Avatar from '@renderer/components/ui/Avatar.vue'
import Chip from '@renderer/components/ui/Chip.vue'

export interface PodiumEntryVm {
  puuid: string
  rank: number
  name: string
  initial: string
  color: string
  iconSrc: string
  tierLabel: string
  tierColor: string
  lp: string
  winRate: number
  games: string
}

defineProps<{ entries: PodiumEntryVm[] }>()
</script>

<template>
  <section v-if="entries.length" class="podium">
    <article
      v-for="entry in entries"
      :key="entry.puuid"
      class="podium__card"
      :class="{ 'podium__card--first': entry.rank === 1 }">
      <span class="podium__medal">{{ entry.rank }}</span>
      <Avatar
        :size="entry.rank === 1 ? 68 : 56"
        :radius="entry.rank === 1 ? 20 : 16"
        :initial="entry.initial"
        :color="entry.color"
        :src="entry.iconSrc"
        :alt="entry.name" />
      <span class="podium__name">{{ entry.name }}</span>
      <Chip
        class="podium__tier"
        icon="gem"
        :text="entry.tierLabel"
        :style="{ color: entry.tierColor }" />
      <div class="podium__lp">
        <span class="podium__lp-value">{{ entry.lp }}</span>
        <span class="podium__lp-unit">LP</span>
      </div>
      <div class="podium__meta">
        <span class="podium__wr">{{ entry.winRate }}% 胜率</span>
        <span class="podium__sep" />
        <span class="podium__games">{{ entry.games }} 场</span>
      </div>
    </article>
  </section>
</template>

<style scoped>
.podium {
  display: flex;
  align-items: flex-end;
  gap: 16px;
}

.podium__card {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 18px;
  border-radius: var(--r-xl);
  background: var(--glass);
  border: 1px solid var(--border);
}

.podium__card--first {
  gap: 12px;
  padding: 24px;
  border-color: var(--blade-gold);
}

.podium__medal {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: var(--bg-hover);
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  font-weight: 700;
  color: var(--text-secondary);
}

.podium__card--first .podium__medal {
  width: 34px;
  height: 34px;
  background: var(--blade-gold);
  color: var(--bg-app);
  font-size: var(--fs-base);
}

.podium__name {
  font-family: var(--font-cn);
  font-size: var(--fs-sm);
  font-weight: 700;
  color: var(--text-primary);
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.podium__card--first .podium__name {
  font-size: var(--fs-base);
}

.podium__tier :deep(.chip__text) {
  font-weight: 600;
}

.podium__lp {
  display: flex;
  align-items: flex-end;
  gap: 4px;
}

.podium__lp-value {
  font-family: var(--font-body);
  font-size: var(--fs-xl);
  font-weight: 700;
  color: var(--text-primary);
}

.podium__card--first .podium__lp-value {
  font-size: var(--fs-xl);
  color: var(--blade-gold);
}

.podium__lp-unit {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

.podium__meta {
  display: flex;
  align-items: center;
  gap: 8px;
}

.podium__wr {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--win);
}

.podium__sep {
  width: 1px;
  height: 10px;
  background: var(--border);
}

.podium__games {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
</style>

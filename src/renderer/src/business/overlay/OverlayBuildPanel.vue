<script setup lang="ts">
/** 推荐出装面板：按阶段（出门 / 核心 / 成型）列出装备图标与胜率。 */
import AppIcon from '@renderer/components/AppIcon.vue'
import type { BuildPhaseView } from './types'

export interface OverlayBuildVm {
  phases: BuildPhaseView[]
  loading: boolean
  error: string
  percentOf: (value: number) => string
}

defineProps<{ vm: OverlayBuildVm }>()
</script>

<template>
  <section class="builds">
    <div v-for="phase in vm.phases" :key="phase.label" class="phase">
      <header class="phase__head">
        <span class="phase__label">{{ phase.label }}</span>
        <span class="phase__spacer" />
        <span class="phase__rate">胜率 {{ vm.percentOf(phase.winRate) }}</span>
        <span class="phase__rate phase__rate--sub">选取 {{ vm.percentOf(phase.pickRate) }}</span>
      </header>
      <div class="phase__items">
        <span v-for="item in phase.items" :key="item.id" class="item" :title="`#${item.id}`">
          <img v-if="item.icon" :src="item.icon" alt="" />
          <span v-else class="item__fallback">{{ item.id }}</span>
        </span>
      </div>
    </div>
    <p v-if="!vm.phases.length" class="empty">
      <AppIcon :name="vm.loading ? 'loader-circle' : 'triangle-alert'" :size="14" />
      <span>{{ vm.loading ? '正在拉推荐出装…' : vm.error || '这个英雄还没有推荐出装' }}</span>
    </p>
  </section>
</template>

<style scoped>
.builds {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.phase {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.phase__head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.phase__label {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-primary);
}

.phase__spacer {
  flex: 1;
}

.phase__rate {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--win);
}

.phase__rate--sub {
  color: var(--text-muted);
}

.phase__items {
  display: flex;
  gap: 6px;
}

.item {
  width: 36px;
  height: 36px;
  border-radius: 9px;
  overflow: hidden;
  background: var(--slot);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.item img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.item__fallback {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

.empty {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 12px 2px;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
</style>

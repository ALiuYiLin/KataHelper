<script setup lang="ts">
/**
 * 战绩行 L2 的标签区（设计稿 MatchRow · 标签）：
 * 一行最多 3 枚 + 「+n」折叠；只有旧 `badges` 数据时退回旧样式。
 */
import AppIcon from '@renderer/components/AppIcon.vue'
import type { MatchTag } from './matchTags'

export interface LegacyBadgeVm {
  label: string
  style: { background: string; color: string; icon: string; iconColor?: string }
}

defineProps<{
  visibleTags: MatchTag[]
  hiddenCount: number
  hiddenText: string
  badges: LegacyBadgeVm[]
  tagStyle: (tag: { kind: string; color: string }) => Record<string, string>
}>()
</script>

<template>
  <span v-if="visibleTags.length" class="mrow__tags">
    <span
      v-for="tag in visibleTags"
      :key="tag.id"
      class="mrow__tag"
      :class="[`mrow__tag--${tag.kind}`]"
      :style="tagStyle(tag)"
      :title="tag.hint">
      <AppIcon v-if="tag.icon" :name="tag.icon" />
      <span>{{ tag.text }}</span>
    </span>
    <span v-if="hiddenCount" class="mrow__more" :title="hiddenText">+{{ hiddenCount }}</span>
  </span>
  <span v-else-if="badges.length" class="mrow__tags">
    <span
      v-for="item in badges"
      :key="item.label"
      class="mrow__badge"
      :style="{ background: item.style.background, color: item.style.color }">
      <AppIcon
        :name="item.style.icon"
        :size="9"
        :style="{ color: item.style.iconColor ?? item.style.color }" />
      <span>{{ item.label }}</span>
    </span>
  </span>
</template>

<style scoped>
.mrow__tags {
  display: flex;
  align-items: center;
  gap: 3px;
  min-width: 0;
  overflow: hidden;
}

.mrow__tag {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  height: 23px;
  padding: 0 9px;
  border-radius: 8px;
  border: 1px solid transparent;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  white-space: nowrap;
}

.mrow__tag--hard {
  font-weight: 700;
}

.mrow__more {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 23px;
  border-radius: 8px;
  background: var(--bg-panel);
  color: var(--text-muted);
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  font-weight: 600;
  cursor: default;
}
</style>

<script setup lang="ts">
/** 对局详情顶栏（设计稿 MatchDetail · TabBar）：5 个 tab + 元信息 + 重播按钮。 */
import AppIcon from '@renderer/components/AppIcon.vue'
import Segmented from '@renderer/components/ui/Segmented.vue'
import type { SegmentOption } from '@renderer/components/ui/types'

const tabModel = defineModel<string>('tab', { required: true })

defineProps<{
  tabs: SegmentOption[]
  metaText: string
  replayBusy: boolean
  replayMessage: string
}>()
const emit = defineEmits<{ replay: [] }>()
</script>

<template>
  <div class="detail__bar">
    <Segmented v-model="tabModel" :options="tabs" />
    <span class="detail__meta">{{ metaText }}</span>
    <button
      class="detail__replay"
      type="button"
      :disabled="replayBusy"
      :title="replayMessage || '在客户端里播放这一局的回放'"
      @click="emit('replay')">
      <AppIcon name="play" :size="13" />
      <span>重播</span>
    </button>
  </div>
</template>

<style scoped>
.detail__bar {
  display: flex;
  align-items: center;
  gap: 10px;
  /* 设计稿 TabBar 高 35.6、Segmented 高 35.6、Tab 高 28.9 */
  height: 36px;
}

/* 设计稿的选中 tab 是实心赤刃 + 白字（其余 tab 灰度图标/文字） */
.detail__bar :deep(.segmented__item--active) {
  background: var(--blade);
  color: #fff;
}
.detail__bar :deep(.segmented__item--active .segmented__icon) {
  opacity: 1;
}

.detail__meta {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

.detail__replay {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  /* 设计稿 ReplayBtn：高 31.1、圆角 radius-xl、底色 #1A2230 + 描边 */
  height: 31px;
  padding: 0 12px;
  border-radius: var(--r-md);
  border: 1px solid var(--border);
  background: var(--bg-panel);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
  cursor: pointer;
}

.detail__replay:hover:not(:disabled) {
  color: var(--text-primary);
  border-color: var(--blade);
}

.detail__replay:disabled {
  opacity: 0.5;
  cursor: default;
}

.detail__replay-msg {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
</style>

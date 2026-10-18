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
      <AppIcon name="play" :size="11" />
      <span>重播</span>
    </button>
  </div>
</template>

<style scoped>
.detail__bar {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 32px;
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
  gap: 5px;
  height: 26px;
  padding: 0 10px;
  border-radius: var(--r-sm);
  border: 1px solid var(--border);
  background: var(--bg-hover);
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

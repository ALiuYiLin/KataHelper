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
  <div class="detail__bar flex h-9 items-center gap-[10px]">
    <Segmented v-model="tabModel" :options="tabs" />
    <span
      class="detail__meta min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap font-cjk text-xs text-subtle">
      {{ metaText }}
    </span>
    <button
      class="detail__replay inline-flex h-[31px] flex-none cursor-pointer items-center gap-1 rounded-md border border-border bg-panel px-3 font-cjk text-xs text-muted-foreground enabled:hover:border-[var(--blade)] enabled:hover:text-foreground disabled:cursor-default disabled:opacity-50"
      type="button"
      :disabled="replayBusy"
      :title="replayMessage || '在客户端里播放这一局的回放'"
      @click="emit('replay')">
      <AppIcon name="play" :size="13" />
      <span>重播</span>
    </button>
  </div>
</template>

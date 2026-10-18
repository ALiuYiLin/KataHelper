<script setup lang="ts">
/**
 * 战绩列表（对局行 + 展开的对局详情 + DEV 预览按钮）。
 *
 * 只负责渲染：数据来自页面（`useMatchList` 那套状态），展开/收起与 DEV 预览用事件回传。
 */
import AppIcon from '@renderer/components/AppIcon.vue'
import MatchDetail from '@renderer/views/record/MatchDetail.vue'
import MatchRow from '@renderer/components/ui/MatchRow.vue'
import type { MatchRowData } from '@renderer/components/ui/types'

export interface MatchListVm {
  rows: MatchRowData[]
  games: Array<{ gameId?: number }>
  expandedGameId: number | null
  devPreview: boolean
  viewerPuuid: string
  recordState: string | null
}

defineProps<{ vm: MatchListVm }>()
const emit = defineEmits<{ toggle: [gameId?: number]; preview: [gameId?: number] }>()
</script>

<template>
  <div v-if="!vm.recordState" class="matches__list">
    <template v-for="(row, index) in vm.rows" :key="index">
      <div class="row-wrap">
        <MatchRow
          :match="row"
          :expanded="vm.expandedGameId === vm.games[index]?.gameId"
          @click="emit('toggle', vm.games[index]?.gameId)" />
        <!-- DEV：用这一局的数据看对局助手（KATA_DEV_PREVIEW=1 时才出现） -->
        <button
          v-if="vm.devPreview"
          class="row-dev"
          type="button"
          title="DEV：把这一局的 10 个人当成「正在选人」喂给对局助手页"
          @click.stop="emit('preview', vm.games[index]?.gameId)">
          <AppIcon name="swords" :size="11" />
          <span>看对局助手</span>
        </button>
      </div>
      <div
        v-if="vm.games[index]?.gameId && vm.expandedGameId === vm.games[index].gameId"
        class="detail">
        <MatchDetail :game-id="vm.games[index].gameId" :my-puuid="vm.viewerPuuid" />
      </div>
    </template>
  </div>
</template>

<style scoped>
.row-wrap {
  position: relative;
}

.row-dev {
  position: absolute;
  right: 8px;
  top: 8px;
  opacity: 0;
  transition: opacity 0.12s ease;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 22px;
  padding: 0 8px;
  border-radius: 5px;
  border: 1px dashed var(--blade);
  background: #000000a6;
  color: var(--blade-strong);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  cursor: pointer;
  z-index: 5;
}

.row-wrap:hover .row-dev {
  opacity: 1;
}

.row-dev:hover {
  background: var(--blade);
  color: #fff;
}

.matches__list {
  display: flex;
  flex-direction: column;
  /* 设计稿 MatchSection：gap space-3(8.9) */
  gap: var(--density-row-gap, 8.9px);
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--text-muted) var(--bg-panel);
  padding-right: 4px;
}

.matches__list::-webkit-scrollbar {
  width: 3px;
}

.matches__list::-webkit-scrollbar-track {
  background: var(--bg-panel);
  border-radius: 2px;
}

.matches__list::-webkit-scrollbar-thumb {
  background: var(--text-muted);
  border-radius: 2px;
}

.detail {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: -2px;
}

.detail__head {
  display: flex;
  align-items: center;
  padding: 0 4px;
}

.detail__spacer {
  flex: 1;
}

.detail__more {
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: var(--r-sm);
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  color: var(--text-secondary);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  transition: filter 0.15s ease;
}

.detail__more:hover {
  filter: brightness(1.15);
  color: var(--text-primary);
}
</style>

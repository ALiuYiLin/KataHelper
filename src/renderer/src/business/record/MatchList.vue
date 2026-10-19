<script setup lang="ts">
/**
 * 战绩列表（对局行 + 展开的对局详情 + DEV 预览按钮）。
 *
 * 只负责渲染：数据来自页面（`useMatchList` 那套状态），展开/收起与 DEV 预览用事件回传。
 *
 * 样式全部工具类化（原来 98 行 scoped CSS）：列表滚动条是 `::-webkit-scrollbar` 伪元素，
 * 工具类用任意变体 `[&::-webkit-scrollbar]:w-[3px]` 表达，`scrollbar-width/color` 走标准属性。
 * DEV 预览按钮平时 `opacity-0`，靠 `.row-wrap` 的具名 group（`group/row`）在 hover 时点亮 ——
 * 用具名 group 是为了不和页面上其它 group 撞车。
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
  <div
    v-if="!vm.recordState"
    class="matches__list flex flex-col gap-[var(--density-row-gap,8.9px)] overflow-y-auto pr-1 [scrollbar-color:var(--text-muted)_var(--bg-panel)] [scrollbar-width:thin] [&::-webkit-scrollbar-thumb]:rounded-[2px] [&::-webkit-scrollbar-thumb]:bg-subtle [&::-webkit-scrollbar-track]:rounded-[2px] [&::-webkit-scrollbar-track]:bg-panel [&::-webkit-scrollbar]:w-[3px]">
    <template v-for="(row, index) in vm.rows" :key="index">
      <div class="row-wrap group/row relative">
        <MatchRow
          :match="row"
          :expanded="vm.expandedGameId === vm.games[index]?.gameId"
          @click="emit('toggle', vm.games[index]?.gameId)" />
        <!-- DEV：用这一局的数据看对局助手（KATA_DEV_PREVIEW=1 时才出现） -->
        <button
          v-if="vm.devPreview"
          class="row-dev absolute top-2 right-2 z-[5] inline-flex h-[22px] cursor-pointer items-center gap-1 rounded-[5px] border border-dashed border-primary bg-[#000000a6] px-2 font-cjk text-xs text-accent-strong opacity-0 transition-opacity duration-[120ms] ease-[cubic-bezier(.25,.1,.25,1)] group-hover/row:opacity-100 hover:bg-[var(--blade)] hover:text-white"
          type="button"
          title="DEV：把这一局的 10 个人当成「正在选人」喂给对局助手页"
          @click.stop="emit('preview', vm.games[index]?.gameId)">
          <AppIcon name="swords" :size="11" />
          <span>看对局助手</span>
        </button>
      </div>
      <div
        v-if="vm.games[index]?.gameId && vm.expandedGameId === vm.games[index].gameId"
        class="detail -mt-0.5 flex flex-col gap-1">
        <MatchDetail :game-id="vm.games[index].gameId" :my-puuid="vm.viewerPuuid" />
      </div>
    </template>
  </div>
</template>

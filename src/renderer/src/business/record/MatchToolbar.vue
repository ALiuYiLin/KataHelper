<script setup lang="ts">
/**
 * 战绩页表头工具栏（设计稿 MatchHeader：队列下拉 / 采集 / 筛选面板 / 每页 / 翻页）。
 *
 * 只做渲染：所有状态在 vm 里，动作通过 emit 回传（页面仍是唯一状态持有者）。
 *
 * 样式全部工具类化（原来 `match-toolbar.css` 278 行）：按钮统一 26 高 / `rounded-sm` /
 * `bg-panel` + 1px `border-border`，hover 只把边线换成主色、字色提到 primary；
 * 下拉与筛选面板都是 `absolute + z-41`，底下垫一层 `fixed inset-0 z-40` 的透明遮罩接管点击。
 * 原文件里的 `.pager__size` / `.pager__unit` 两条已无对应节点（早先的每页 Segmented 撤了），
 * 迁移时直接丢掉。
 */
import AppIcon from '@renderer/components/AppIcon.vue'
import SectionHeader from '@renderer/components/ui/SectionHeader.vue'
import type { SegmentOption } from '@renderer/components/ui/types'

export interface ChampionOption {
  id: number
  name: string
}

export interface MatchToolbarVm {
  collecting: boolean
  collectedGames: boolean
  queueOpen: boolean
  sizeOpen: boolean
  filterOpen: boolean
  queueLabel: string
  activeFilterCount: number
  resultFilter: 'all' | 'win' | 'lose'
  championFilter: number
  championOptions: ChampionOption[]
  pageSize: number
  page: number
  pageCount: number
  totalGames: number
  /** 已格式化的总场次（带千分位） */
  totalGamesText: string
  /** 当前队列筛选值（与 filters 的 option.value 比较） */
  filter: string | number
  loadedCount: number
  filters: SegmentOption[]
  pageSizeOptions: SegmentOption[]
}

defineProps<{ vm: MatchToolbarVm }>()
const emit = defineEmits<{
  toggleQueue: []
  toggleSize: []
  toggleFilter: []
  pickQueue: [value: string | number]
  pickPageSize: [value: string | number]
  clearFilters: []
  startCollect: []
  goPage: [page: number]
  setResult: [value: 'all' | 'win' | 'lose']
  setChampion: [id: number]
}>()
</script>

<template>
  <SectionHeader title="对局记录" :sub="`已加载 ${vm.loadedCount} 条 · 共 ${vm.totalGamesText} 场`">
    <!-- 采集模式里筛选是禁用的（设计稿 zRdg0 的 DisabledToolbar） -->
    <!-- 队列筛选（设计稿 MatchHeader 的 QueueSel：下拉） -->
    <div v-if="!vm.collecting" class="hd-select relative">
      <button
        class="hd-btn inline-flex h-[26px] cursor-pointer items-center gap-[5px] rounded-sm border border-border bg-panel px-[9px] font-cjk text-xs text-muted-foreground hover:border-primary hover:text-foreground"
        type="button"
        @click="emit('toggleQueue')">
        <AppIcon name="chevron-down" :size="11" class="hd-btn__lead text-subtle" />
        <span class="hd-btn__label">{{ vm.queueLabel }}</span>
        <AppIcon name="chevron-down" :size="11" />
      </button>
      <div
        v-if="vm.queueOpen"
        class="hd-backdrop fixed inset-0 z-40"
        @click="emit('toggleQueue')" />
      <div
        v-if="vm.queueOpen"
        class="hd-menu absolute top-[30px] left-0 z-[41] flex min-w-[110px] flex-col gap-0.5 rounded-md border border-border-strong bg-elevated p-1 shadow-[0_10px_30px_#00000073]">
        <button
          v-for="option in vm.filters"
          :key="String(option.value)"
          class="hd-menu__item cursor-pointer rounded-[6px] border-none px-2 py-[5px] text-left font-cjk text-xs"
          :class="
            option.value === vm.filter
              ? 'hd-menu__item--active bg-accent-soft font-semibold text-accent-strong'
              : 'bg-transparent text-muted-foreground hover:bg-accent hover:text-foreground'
          "
          type="button"
          @click="emit('pickQueue', option.value)">
          {{ option.value === 'all' ? '全部队列' : option.label }}
        </button>
      </div>
    </div>
    <span
      v-else
      class="collect__locked inline-flex h-[26px] items-center gap-[5px] rounded-sm border border-dashed border-border px-[10px] font-cjk text-xs text-subtle">
      <AppIcon name="lock" :size="11" />
      <span>采集中，筛选已禁用</span>
    </span>
    <button
      v-if="!vm.collectedGames"
      class="collect__start ml-2 inline-flex h-[26px] cursor-pointer items-center gap-[5px] rounded-sm border border-border bg-panel px-[10px] font-cjk text-xs text-muted-foreground enabled:hover:border-primary enabled:hover:text-foreground disabled:cursor-default disabled:opacity-[0.55]"
      type="button"
      title="用 SGP 批量扫描历史对局（一次 100 场，最多 12 页 = 1200 场）"
      :disabled="vm.collecting"
      @click="emit('startCollect')">
      <AppIcon name="download" :size="12" />
      <span>采集</span>
    </button>

    <!-- 筛选（设计稿 MatchHeader 的 FilterBtn）：结果 + 英雄，和队列筛选叠加 -->
    <div v-if="!vm.collecting" class="filter-box relative ml-2">
      <button
        class="filter-btn inline-flex h-[26px] cursor-pointer items-center gap-[5px] rounded-sm border px-[10px] font-cjk text-xs"
        :class="
          vm.activeFilterCount > 0
            ? 'filter-btn--on border-primary text-accent-strong'
            : 'border-border bg-panel text-muted-foreground'
        "
        type="button"
        @click="emit('toggleFilter')">
        <AppIcon name="filter" :size="12" />
        <span>筛选</span>
        <span
          v-if="vm.activeFilterCount"
          class="filter-btn__count h-[14px] min-w-[14px] rounded-full bg-primary text-center text-xs leading-[14px] text-white">
          {{ vm.activeFilterCount }}
        </span>
      </button>
      <div
        v-if="vm.filterOpen"
        class="filter-backdrop fixed inset-0 z-40"
        @click="emit('toggleFilter')" />
      <div
        v-if="vm.filterOpen"
        class="filter-panel absolute top-8 right-0 z-[41] flex w-[260px] flex-col gap-[6px] rounded-md border border-border-strong bg-elevated p-3 shadow-[0_10px_30px_#00000073]">
        <span class="filter-panel__label font-cjk text-xs text-subtle">结果</span>
        <div class="filter-panel__row flex gap-[6px]">
          <button
            v-for="item in [
              { value: 'all', label: '全部' },
              { value: 'win', label: '胜' },
              { value: 'lose', label: '负' }
            ]"
            :key="item.value"
            class="filter-panel__chip cursor-pointer rounded-[6px] border px-[9px] py-[3px] font-cjk text-xs"
            :class="
              vm.resultFilter === item.value
                ? 'filter-panel__chip--on border-primary bg-accent-soft font-semibold text-accent-strong'
                : 'border-border bg-panel text-muted-foreground'
            "
            type="button"
            @click="emit('setResult', item.value as 'all' | 'win' | 'lose')">
            {{ item.label }}
          </button>
        </div>
        <span class="filter-panel__label font-cjk text-xs text-subtle">英雄</span>
        <div
          class="filter-panel__row filter-panel__row--wrap flex max-h-[120px] flex-wrap gap-[6px] overflow-y-auto">
          <button
            class="filter-panel__chip cursor-pointer rounded-[6px] border px-[9px] py-[3px] font-cjk text-xs"
            :class="
              vm.championFilter === 0
                ? 'filter-panel__chip--on border-primary bg-accent-soft font-semibold text-accent-strong'
                : 'border-border bg-panel text-muted-foreground'
            "
            type="button"
            @click="emit('setChampion', 0)">
            全部
          </button>
          <button
            v-for="option in vm.championOptions"
            :key="option.id"
            class="filter-panel__chip cursor-pointer rounded-[6px] border px-[9px] py-[3px] font-cjk text-xs"
            :class="
              vm.championFilter === option.id
                ? 'filter-panel__chip--on border-primary bg-accent-soft font-semibold text-accent-strong'
                : 'border-border bg-panel text-muted-foreground'
            "
            type="button"
            @click="emit('setChampion', option.id)">
            {{ option.name }}
          </button>
        </div>
        <button
          class="filter-panel__clear mt-1 cursor-pointer self-end border-none bg-transparent font-cjk text-xs text-subtle hover:text-foreground"
          type="button"
          @click="emit('clearFilters')">
          清除筛选
        </button>
      </div>
    </div>

    <!-- 每页条数与翻页（设计稿 MatchHeader 的 PageSize / Pager）；采集模式用客户端分页，这里不出现 -->
    <template v-if="!vm.collectedGames">
      <div class="hd-select relative">
        <button
          class="hd-btn inline-flex h-[26px] cursor-pointer items-center gap-[5px] rounded-sm border border-border bg-panel px-[9px] font-cjk text-xs text-muted-foreground hover:border-primary hover:text-foreground"
          type="button"
          @click="emit('toggleSize')">
          <span class="hd-btn__label">{{ vm.pageSize }} / 页</span>
          <AppIcon name="chevron-down" :size="11" />
        </button>
        <div
          v-if="vm.sizeOpen"
          class="hd-backdrop fixed inset-0 z-40"
          @click="emit('toggleSize')" />
        <div
          v-if="vm.sizeOpen"
          class="hd-menu hd-menu--right absolute top-[30px] right-0 z-[41] flex min-w-[110px] flex-col gap-0.5 rounded-md border border-border-strong bg-elevated p-1 shadow-[0_10px_30px_#00000073]">
          <button
            v-for="option in vm.pageSizeOptions"
            :key="String(option.value)"
            class="hd-menu__item cursor-pointer rounded-[6px] border-none px-2 py-[5px] text-left font-cjk text-xs"
            :class="
              option.value === vm.pageSize
                ? 'hd-menu__item--active bg-accent-soft font-semibold text-accent-strong'
                : 'bg-transparent text-muted-foreground hover:bg-accent hover:text-foreground'
            "
            type="button"
            @click="emit('pickPageSize', option.value)">
            {{ option.label }} / 页
          </button>
        </div>
      </div>
      <div class="pager ml-2 inline-flex items-center gap-1">
        <button
          class="pager__btn inline-flex size-6 cursor-pointer items-center justify-center rounded-sm border border-border bg-panel text-muted-foreground enabled:hover:border-primary enabled:hover:text-foreground disabled:cursor-default disabled:opacity-[0.45]"
          type="button"
          :title="`上一页（LCU 只保留最近约 ${vm.totalGames} 局；要看更多历史请用「采集」）`"
          :disabled="vm.page <= 1"
          @click="emit('goPage', vm.page - 1)">
          <AppIcon name="chevron-left" :size="12" />
        </button>
        <span
          class="pager__text tnum min-w-[44px] text-center font-sans text-xs text-muted-foreground"
          :title="`LCU 的近期对局只到 ${vm.totalGames} 局；更多历史用「采集」`">
          {{ vm.page }} / {{ vm.pageCount }}
        </span>
        <button
          class="pager__btn inline-flex size-6 cursor-pointer items-center justify-center rounded-sm border border-border bg-panel text-muted-foreground enabled:hover:border-primary enabled:hover:text-foreground disabled:cursor-default disabled:opacity-[0.45]"
          type="button"
          title="下一页"
          :disabled="vm.page >= vm.pageCount"
          @click="emit('goPage', vm.page + 1)">
          <AppIcon name="chevron-right" :size="12" />
        </button>
      </div>
    </template>
  </SectionHeader>
</template>

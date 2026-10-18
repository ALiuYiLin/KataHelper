<script setup lang="ts">
/**
 * 战绩页表头工具栏（设计稿 MatchHeader：队列下拉 / 采集 / 筛选面板 / 每页 / 翻页）。
 *
 * 只做渲染：所有状态在 vm 里，动作通过 emit 回传（页面仍是唯一状态持有者）。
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
    <div v-if="!vm.collecting" class="hd-select">
      <button class="hd-btn" type="button" @click="emit('toggleQueue')">
        <AppIcon name="chevron-down" :size="11" class="hd-btn__lead" />
        <span class="hd-btn__label">{{ vm.queueLabel }}</span>
        <AppIcon name="chevron-down" :size="11" />
      </button>
      <div v-if="vm.queueOpen" class="hd-backdrop" @click="emit('toggleQueue')" />
      <div v-if="vm.queueOpen" class="hd-menu">
        <button
          v-for="option in vm.filters"
          :key="String(option.value)"
          class="hd-menu__item"
          :class="{ 'hd-menu__item--active': option.value === vm.filter }"
          type="button"
          @click="emit('pickQueue', option.value)">
          {{ option.value === 'all' ? '全部队列' : option.label }}
        </button>
      </div>
    </div>
    <span v-else class="collect__locked">
      <AppIcon name="lock" :size="11" />
      <span>采集中，筛选已禁用</span>
    </span>
    <button
      v-if="!vm.collectedGames"
      class="collect__start"
      type="button"
      title="用 SGP 批量扫描历史对局（一次 100 场，最多 12 页 = 1200 场）"
      :disabled="vm.collecting"
      @click="emit('startCollect')">
      <AppIcon name="download" :size="12" />
      <span>采集</span>
    </button>

    <!-- 筛选（设计稿 MatchHeader 的 FilterBtn）：结果 + 英雄，和队列筛选叠加 -->
    <div v-if="!vm.collecting" class="filter-box">
      <button
        class="filter-btn"
        :class="{ 'filter-btn--on': vm.activeFilterCount > 0 }"
        type="button"
        @click="emit('toggleFilter')">
        <AppIcon name="filter" :size="12" />
        <span>筛选</span>
        <span v-if="vm.activeFilterCount" class="filter-btn__count">
          {{ vm.activeFilterCount }}
        </span>
      </button>
      <div v-if="vm.filterOpen" class="filter-backdrop" @click="emit('toggleFilter')" />
      <div v-if="vm.filterOpen" class="filter-panel">
        <span class="filter-panel__label">结果</span>
        <div class="filter-panel__row">
          <button
            v-for="item in [
              { value: 'all', label: '全部' },
              { value: 'win', label: '胜' },
              { value: 'lose', label: '负' }
            ]"
            :key="item.value"
            class="filter-panel__chip"
            :class="{ 'filter-panel__chip--on': vm.resultFilter === item.value }"
            type="button"
            @click="emit('setResult', item.value as 'all' | 'win' | 'lose')">
            {{ item.label }}
          </button>
        </div>
        <span class="filter-panel__label">英雄</span>
        <div class="filter-panel__row filter-panel__row--wrap">
          <button
            class="filter-panel__chip"
            :class="{ 'filter-panel__chip--on': vm.championFilter === 0 }"
            type="button"
            @click="emit('setChampion', 0)">
            全部
          </button>
          <button
            v-for="option in vm.championOptions"
            :key="option.id"
            class="filter-panel__chip"
            :class="{ 'filter-panel__chip--on': vm.championFilter === option.id }"
            type="button"
            @click="emit('setChampion', option.id)">
            {{ option.name }}
          </button>
        </div>
        <button class="filter-panel__clear" type="button" @click="emit('clearFilters')">
          清除筛选
        </button>
      </div>
    </div>

    <!-- 每页条数与翻页（设计稿 MatchHeader 的 PageSize / Pager）；采集模式用客户端分页，这里不出现 -->
    <template v-if="!vm.collectedGames">
      <div class="hd-select">
        <button class="hd-btn" type="button" @click="emit('toggleSize')">
          <span class="hd-btn__label">{{ vm.pageSize }} / 页</span>
          <AppIcon name="chevron-down" :size="11" />
        </button>
        <div v-if="vm.sizeOpen" class="hd-backdrop" @click="emit('toggleSize')" />
        <div v-if="vm.sizeOpen" class="hd-menu hd-menu--right">
          <button
            v-for="option in vm.pageSizeOptions"
            :key="String(option.value)"
            class="hd-menu__item"
            :class="{ 'hd-menu__item--active': option.value === vm.pageSize }"
            type="button"
            @click="emit('pickPageSize', option.value)">
            {{ option.label }} / 页
          </button>
        </div>
      </div>
      <div class="pager">
        <button
          class="pager__btn"
          type="button"
          :title="`上一页（LCU 只保留最近约 ${vm.totalGames} 局；要看更多历史请用「采集」）`"
          :disabled="vm.page <= 1"
          @click="emit('goPage', vm.page - 1)">
          <AppIcon name="chevron-left" :size="12" />
        </button>
        <span
          class="pager__text tnum"
          :title="`LCU 的近期对局只到 ${vm.totalGames} 局；更多历史用「采集」`">
          {{ vm.page }} / {{ vm.pageCount }}
        </span>
        <button
          class="pager__btn"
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

<style scoped src="./match-toolbar.css"></style>

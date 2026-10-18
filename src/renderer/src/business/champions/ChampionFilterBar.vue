<script setup lang="ts">
/**
 * 筛选条（设计稿 FilterBar）：搜索 / 位置分段 / 段位（静态）/ 排序下拉 / 数据日期（静态）。
 *
 * 搜索与位置用 `v-model`（search / role），排序与清空走事件，组件内不存业务状态。
 */
import AppIcon from '@renderer/components/AppIcon.vue'
import Segmented from '@renderer/components/ui/Segmented.vue'
import type { SegmentOption } from '@renderer/components/ui/types'
import type { StatsSort } from '@renderer/api/champion-stats'

export interface SortOption {
  label: string
  value: StatsSort
}

const queryModel = defineModel<string>('query', { required: true })
const roleModel = defineModel<string | number>('role', { required: true })

defineProps<{
  roleFilters: SegmentOption[]
  sortOptions: SortOption[]
  sort: StatsSort
  sortLabel: string
  sortOpen: boolean
  statDateText: string
  hasQuery: boolean
}>()
const emit = defineEmits<{
  toggleSort: []
  pickSort: [value: StatsSort]
  clearQuery: []
}>()
</script>

<template>
  <div class="filters">
    <label class="search">
      <AppIcon name="search" :size="14" class="search__icon" />
      <input v-model="queryModel" class="search__input" type="search" placeholder="搜索英雄名称" />
      <button
        v-if="hasQuery"
        class="search__clear"
        type="button"
        title="清空"
        @click="emit('clearQuery')">
        <AppIcon name="x" :size="12" />
      </button>
    </label>
    <div class="filters__roles">
      <Segmented v-model="roleModel" :options="roleFilters" />
    </div>
    <span class="filters__spacer" />

    <!-- 段位：国服这个接口只提供「全段位」一档，所以不做成可点，免得假装有筛选 -->
    <span class="filter-chip filter-chip--static" title="国服官方接口目前只提供全段位数据">
      <AppIcon name="shield" :size="14" />
      <span class="filter-chip__label">段位</span>
      <span class="filter-chip__value">全段位</span>
    </span>

    <!-- 排序：直接切换官方四个榜（真实生效） -->
    <div class="filter-select">
      <button class="filter-chip" type="button" @click="emit('toggleSort')">
        <AppIcon name="arrow-down-wide-narrow" :size="14" />
        <span class="filter-chip__label">排序</span>
        <span class="filter-chip__value">{{ sortLabel }}</span>
        <AppIcon name="chevron-down" :size="13" />
      </button>
      <div v-if="sortOpen" class="filter-menu-backdrop" @click="emit('toggleSort')" />
      <div v-if="sortOpen" class="filter-menu">
        <button
          v-for="option in sortOptions"
          :key="option.value"
          class="filter-menu__item"
          :class="{ 'filter-menu__item--active': option.value === sort }"
          type="button"
          @click="emit('pickSort', option.value)">
          {{ option.label }}
        </button>
      </div>
    </div>

    <!-- 周期：官方数据是按天统计的快照，这里显示接口给的统计日期（T-1） -->
    <span class="filter-chip filter-chip--static" title="官方数据为每日快照（T-1）">
      <AppIcon name="calendar" :size="14" />
      <span class="filter-chip__label">数据日期</span>
      <span class="filter-chip__value">{{ statDateText }}</span>
    </span>
  </div>
</template>

<style scoped>
.search {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 10px;
  border-radius: var(--r-md);
  border: 1px solid var(--border);
  background: var(--bg-panel);
  min-width: 190px;
}

.search:focus-within {
  border-color: var(--blade);
}

.search__icon {
  flex: none;
  color: var(--text-muted);
}

.search__input {
  flex: 1;
  min-width: 0;
  background: transparent;
  border: none;
  outline: none;
  color: var(--text-primary);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
}

.search__input::placeholder {
  color: var(--text-muted);
}

.search__clear {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  border: none;
  background: var(--bg-hover);
  color: var(--text-muted);
  cursor: pointer;
}

.filters {
  flex: none;
  display: flex;
  align-items: center;
  gap: 12px;
}

.filters__spacer {
  flex: 1;
}

.filters__roles :deep(.segmented) {
  gap: 4px;
  padding: 4px;
  border-radius: 12px;
}

.filters__roles :deep(.segmented__item) {
  padding: 7px 16px;
  border-radius: 9px;
}

.filters__roles :deep(.segmented__item--active) {
  background: var(--blade);
  color: #fff;
}

.filter-chip {
  flex: none;
  height: 38px;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 14px;
  border-radius: 11px;
  background: var(--bg-panel);
  border: 1px solid var(--border);
  color: var(--text-muted);
}

.filter-chip__label {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

.filter-chip__value {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-primary);
}

.filter-chip--static {
  cursor: default;
}

.filter-select {
  position: relative;
  flex: none;
}

.filter-menu-backdrop {
  position: fixed;
  inset: 0;
  z-index: 20;
}

.filter-menu {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  z-index: 21;
  min-width: 132px;
  padding: 5px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  border-radius: 12px;
  background: var(--bg-elevated);
  border: 1px solid var(--border-strong);
  box-shadow: 0 12px 32px #00000066;
}

.filter-menu__item {
  padding: 8px 12px;
  border-radius: var(--r-sm);
  text-align: left;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
}

.filter-menu__item:hover {
  background: var(--bg-hover);
  color: var(--text-primary);
}

.filter-menu__item--active {
  background: var(--blade-soft);
  color: var(--blade-strong);
  font-weight: 600;
}

.col--rank {
  flex: none;
  width: 48px;
}

.col--champ {
  flex: 1;
  min-width: 0;
}

.col--role {
  flex: none;
  width: 84px;
}

.col--tier {
  flex: none;
  width: 68px;
}

.col--num {
  flex: none;
  width: 88px;
}

.col--games {
  flex: none;
  width: 104px;
}

.col--spark {
  flex: none;
  width: 96px;
}

.col--center {
  text-align: center;
}

.col--right {
  text-align: right;
}
</style>

<script setup lang="ts">
/**
 * 梯队表（设计稿 TierTable）：表头 + 8 行/页 + 空态 + 页脚分页。
 *
 * 行数据由页面映射成 `ChampionRowVm`（含熟练度 / 段位 chip / 趋势柱），翻页用事件回传。
 */
import IconButton from '@renderer/components/ui/IconButton.vue'
import ChampionTierRow from './ChampionTierRow.vue'

export interface ChampionRowVm {
  key: string
  rank: number
  name: string
  title: string
  initial: string
  icon?: string
  roleKey: string
  roleLabel: string
  tier: string
  winRate: string
  delta?: string | null
  deltaWin?: boolean
  pickRate: string
  banRate: string
  rankChangeText: string
  rankChangeUp?: boolean | null
  spark: number[]
  mastery?: { level: number; points: string }
}

export interface ChampionTableVm {
  rows: ChampionRowVm[]
  page: number
  visiblePages: number[]
  rangeText: string
  loading: boolean
  error: string
}

defineProps<{ vm: ChampionTableVm }>()
const emit = defineEmits<{ goPage: [page: number] }>()
</script>

<template>
  <section class="table">
    <header class="table__head">
      <span class="table__th col--rank col--center">排名</span>
      <span class="table__th col--champ">英雄</span>
      <span class="table__th col--role">位置</span>
      <span class="table__th col--tier col--center">梯队</span>
      <span class="table__th col--num col--right">胜率</span>
      <span class="table__th col--num col--right">登场率</span>
      <span class="table__th col--num col--right">禁用率</span>
      <span class="table__th col--games col--right" title="接口原生字段，正数表示名次上升">
        名次变化
      </span>
      <span class="table__th col--spark col--right">近 7 日</span>
    </header>

    <div class="table__body">
      <ChampionTierRow v-for="row in vm.rows" :key="row.key" :row="row" />

      <p v-if="!vm.rows.length && !vm.loading" class="table__empty">
        {{ vm.error ? '统计接口暂时不可用，稍后再试' : '当前没有符合条件的英雄' }}
      </p>
    </div>

    <footer class="table__foot">
      <span class="table__info">{{ vm.rangeText }}</span>
      <span class="table__spacer" />
      <IconButton
        icon="chevron-left"
        :size="30"
        :icon-size="15"
        @click="emit('goPage', vm.page - 1)" />
      <button
        v-for="item in vm.visiblePages"
        :key="item"
        class="page-btn tnum"
        :class="{ 'page-btn--active': item === vm.page }"
        type="button"
        @click="emit('goPage', item)">
        {{ item }}
      </button>
      <IconButton
        icon="chevron-right"
        :size="30"
        :icon-size="15"
        @click="emit('goPage', vm.page + 1)" />
    </footer>
  </section>
</template>

<style scoped src="./champion-tier-table.css"></style>

<script setup lang="ts">
import { computed } from 'vue'
import StatusCard from '@renderer/components/ui/StatusCard.vue'
import ChampionVersionBar from '@renderer/business/champions/ChampionVersionBar.vue'
import ChampionNotice from '@renderer/business/champions/ChampionNotice.vue'
import ChampionFilterBar from '@renderer/business/champions/ChampionFilterBar.vue'
import ChampionTierTable from '@renderer/business/champions/ChampionTierTable.vue'
import type { ChampionTableVm } from '@renderer/business/champions/ChampionTierTable.vue'
import { useConnection } from '@renderer/utils/connection'
import { useChampionTable } from './useChampionTable'

/* 数据层（统计 / 熟练度 / 分页 / 筛选）已抽到 ./useChampionTable */
const {
  ROLE_FILTERS,
  SORT_OPTIONS,
  role,
  page,
  query,
  sort,
  sortOpen,
  sortLabel,
  stats,
  statsLoading,
  statsError,
  loadStats,
  pickSort,
  pageRows,
  visiblePages,
  rangeText,
  versionText,
  statDateText,
  summaryMetrics,
  goPage
} = useChampionTable()

/** StatusCard 抛出的动作 key：reconnect / pick-path（其余 key 本页没有） */
/* ---------------- 抽到 business/champions/ 的表格视图模型 ---------------- */

const tableVm = computed<ChampionTableVm>(() => ({
  rows: pageRows.value.map((row) => ({
    key: row.key,
    rank: row.rank,
    name: row.name,
    title: row.title,
    initial: row.initial,
    icon: row.icon,
    roleKey: row.roleKey,
    roleLabel: row.roleLabel,
    tier: row.tier,
    winRate: row.winRate,
    delta: row.delta,
    deltaWin: row.deltaWin,
    pickRate: row.pickRate,
    banRate: row.banRate,
    rankChangeText: row.rankChangeText,
    rankChangeUp: row.rankChangeUp,
    spark: row.spark,
    mastery: row.mastery ? { level: row.mastery.level, points: row.mastery.points } : undefined
  })),
  page: page.value,
  visiblePages: visiblePages.value,
  rangeText: rangeText.value,
  loading: statsLoading.value,
  error: statsError.value
}))

/* ---------------- 未连接态（设计稿 D6h8C） ---------------- */

const { connected, checking, error, reconnect, pickInstallPath } = useConnection()

/**
 * 国服统计不依赖 LCU，所以只有「没连客户端 **且** 统计也没拿到」时才整页显示状态卡；
 * 只要能拿到统计就照常出表格，未连接只在摘要里体现（熟练度不可用）。
 */
const showStatusCard = computed(() => !connected && !stats.value?.champions.length)

/** StatusCard 抛出的动作 key：reconnect / pick-path（其余 key 本页没有） */
async function onStatusAction(key: string): Promise<void> {
  if (key === 'reconnect') await reconnect()
  if (key === 'pick-path') await pickInstallPath()
}
</script>

<template>
  <div class="page" :class="{ 'page--status': showStatusCard }">
    <!-- 未连接且统计也拿不到（设计稿 D6h8C）：整页状态卡 -->
    <StatusCard
      v-if="showStatusCard"
      :state="checking ? 'loading' : 'disconnected'"
      :sub="error || undefined"
      @action="onStatusAction" />

    <template v-else>
      <!-- VersionSummary -->
      <ChampionVersionBar :version-text="versionText" :metrics="summaryMetrics" />

      <!-- 统计加载 / 失败提示（数据来自国服官方接口，可能偶尔不可用） -->
      <ChampionNotice :error="statsError" :loading="statsLoading" @retry="loadStats(true)" />

      <!-- FilterBar -->
      <ChampionFilterBar
        v-model:query="query"
        v-model:role="role"
        :role-filters="ROLE_FILTERS"
        :sort-options="SORT_OPTIONS"
        :sort="sort"
        :sort-label="sortLabel"
        :sort-open="sortOpen"
        :stat-date-text="statDateText"
        :has-query="Boolean(query)"
        @toggle-sort="sortOpen = !sortOpen"
        @pick-sort="pickSort"
        @clear-query="query = ''" />

      <!-- TierTable -->
      <ChampionTierTable :vm="tableVm" @go-page="goPage" />
    </template>
  </div>
</template>

<style scoped src="./champions.css"></style>

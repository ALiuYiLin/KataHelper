<script setup lang="ts">
/**
 * 梯队表（设计稿 TierTable）：表头 + 8 行/页 + 空态 + 页脚分页。
 *
 * 行数据由页面映射成 `ChampionRowVm`（含熟练度 / 段位 chip / 趋势柱），翻页用事件回传。
 */
import Avatar from '@renderer/components/ui/Avatar.vue'
import IconButton from '@renderer/components/ui/IconButton.vue'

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
      <div v-for="row in vm.rows" :key="row.key" class="tier-row">
        <div class="tier-row__rank col--rank">
          <span v-if="row.rank <= 3" class="rank-badge" :class="`rank-badge--${row.rank}`">
            {{ row.rank }}
          </span>
          <span v-else class="rank-text tnum">{{ row.rank }}</span>
        </div>

        <div class="tier-row__champ col--champ">
          <Avatar :size="38" :radius="11" :initial="row.initial" :src="row.icon" :alt="row.name" />
          <div class="tier-row__names">
            <span class="tier-row__name">{{ row.name }}</span>
            <span class="tier-row__title">{{ row.title }}</span>
          </div>
          <!-- 真实数据：LCU 熟练度（DDragon key 对齐 championId），不新增列，见下方 @container 说明 -->
          <span v-if="row.mastery" class="mastery">
            <span class="mastery__level">Lv.{{ row.mastery.level }}</span>
            <span class="mastery__points tnum">{{ row.mastery.points }}</span>
          </span>
        </div>

        <div class="tier-row__role col--role">
          <span class="role-chip" :class="`role-chip--${row.roleKey}`">
            {{ row.roleLabel }}
          </span>
        </div>

        <div class="tier-row__tier col--tier">
          <span class="tier-badge" :class="`tier-badge--${row.tier.toLowerCase()}`">
            {{ row.tier }}
          </span>
        </div>

        <div class="tier-row__num col--num">
          <span class="row-wr tnum">{{ row.winRate }}</span>
          <span
            v-if="row.delta"
            class="row-delta tnum"
            :class="row.deltaWin ? 'row-delta--win' : 'row-delta--loss'">
            {{ row.delta }}
          </span>
          <!-- 涨跌要本地至少两天的快照才算得出来，没有就如实显示占位符 -->
          <span v-else class="row-delta row-delta--muted" title="需要本地积累至少 2 天数据">—</span>
        </div>

        <div class="tier-row__num col--num">
          <span class="tnum">{{ row.pickRate }}</span>
        </div>
        <div class="tier-row__num col--num">
          <span class="tnum">{{ row.banRate }}</span>
        </div>
        <div class="tier-row__num col--games">
          <span
            class="tnum"
            :class="{
              'row-delta--win': row.rankChangeUp === true,
              'row-delta--loss': row.rankChangeUp === false
            }">
            {{ row.rankChangeText }}
          </span>
        </div>

        <div class="tier-row__spark col--spark">
          <span
            v-for="(bar, index) in row.spark"
            :key="index"
            class="spark-bar"
            :style="{ height: `${bar}px`, opacity: 0.35 + index * 0.13 }" />
          <span
            v-if="!row.spark.length"
            class="spark-empty"
            title="走势来自本地每日快照，需要几天数据">
            —
          </span>
        </div>
      </div>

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

<style scoped>
.table {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  border-radius: 18px;
  background: var(--glass);
  border: 1px solid var(--border);
  backdrop-filter: blur(10px);
  overflow: hidden;
}

.table__head {
  flex: none;
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 13px 20px;
  background: var(--bg-elevated);
  border-bottom: 1px solid var(--border);
}

.table__th {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-muted);
}

.table__body {
  flex: 1;
  min-height: 0;
  overflow: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--text-muted) var(--bg-panel);
}

.table__body::-webkit-scrollbar {
  width: 3px;
  height: 3px;
}

.table__body::-webkit-scrollbar-track {
  background: var(--bg-panel);
  border-radius: 2px;
}

.table__body::-webkit-scrollbar-thumb {
  background: var(--text-muted);
  border-radius: 2px;
}

.table__empty {
  padding: 20px;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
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

.tier-row {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 13px 20px;
  border-bottom: 1px solid var(--border);
}

.tier-row__rank {
  display: flex;
  align-items: center;
  justify-content: center;
}

.rank-badge {
  width: 26px;
  height: 26px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  font-weight: 700;
}

.rank-badge--1 {
  background: var(--blade-gold);
  color: var(--chip-dark);
}

.rank-badge--2,
.rank-badge--3 {
  background: var(--bg-hover);
  color: var(--text-primary);
}

.rank-text {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-muted);
}

.tier-row__champ {
  display: flex;
  align-items: center;
  gap: 12px;
  /* 作为容器查询的参照：英雄列被压窄时隐藏熟练度徽标（见 .mastery 的 @container） */
  container-type: inline-size;
}

.tier-row__names {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.tier-row__name {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tier-row__title {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mastery {
  flex: none;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 3px 8px;
  border-radius: 6px;
  background: var(--bg-elevated);
}

.mastery__level {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  font-weight: 700;
  color: var(--blade-strong);
}

.mastery__points {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
}

.tier-row__role {
  display: flex;
  align-items: center;
}

.role-chip {
  display: inline-flex;
  align-items: center;
  padding: 3px 9px;
  border-radius: 6px;
  background: var(--bg-elevated);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 500;
}

.role-chip--top {
  color: var(--loss);
}

.role-chip--jungle {
  color: var(--win);
}

.role-chip--mid {
  color: var(--blade-strong);
}

.role-chip--bot {
  color: var(--blade-gold);
}

.role-chip--support {
  color: color-mix(in srgb, var(--win) 82%, #fff);
}

.tier-row__tier {
  display: flex;
  align-items: center;
  justify-content: center;
}

.tier-badge {
  display: inline-flex;
  align-items: center;
  padding: 3px 10px;
  border-radius: 7px;
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  font-weight: 700;
}

.tier-badge--t1 {
  background: color-mix(in srgb, var(--blade-gold) 13%, transparent);
  color: var(--blade-gold);
}

.tier-badge--t2,
.tier-badge--t3 {
  background: var(--bg-hover);
  color: var(--text-secondary);
}

.tier-row__num {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
}

.row-wr {
  font-weight: 600;
  color: var(--text-primary);
}

.row-delta {
  font-size: var(--fs-xs);
}

.row-delta--win {
  color: var(--win);
}

.row-delta--loss {
  color: var(--loss);
}

.row-delta--muted {
  color: var(--text-muted);
}

.tier-row__spark {
  display: flex;
  align-items: flex-end;
  justify-content: flex-end;
  gap: 4px;
  height: 24px;
}

.spark-bar {
  width: 6px;
  border-radius: 2px;
  background: var(--blade);
}

.spark-empty {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

.table__foot {
  flex: none;
  display: flex;
  align-items: center;
  padding: 13px 20px;
  background: var(--bg-elevated);
  border-top: 1px solid var(--border);
}

.table__info {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

.table__spacer {
  flex: 1;
}

.table__foot :deep(.icon-btn) {
  border-radius: 8px;
}

.page-btn {
  width: 30px;
  height: 30px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  background: var(--bg-panel);
  border: 1px solid var(--border);
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-secondary);
}

.page-btn--active {
  background: var(--blade);
  border-color: transparent;
  color: #fff;
}
</style>

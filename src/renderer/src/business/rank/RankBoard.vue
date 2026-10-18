<script setup lang="ts">
/**
 * 巅峰榜单（设计稿 Leaderboard）：表头 + 行区（clip + 3px 滚动条）+ 空态 + 页脚分页。
 *
 * 只负责渲染：行数据由页面映射成 `BoardRowVm`，翻页用事件回传。
 */
import AppIcon from '@renderer/components/AppIcon.vue'
import Avatar from '@renderer/components/ui/Avatar.vue'

export interface BoardRowVm {
  puuid: string
  rank: number
  name: string
  tag: string
  initial: string
  color: string
  iconSrc: string
  tierLabel: string
  tierColor: string
  lp: string
  winRate: number
  games: string
  spark: number[]
}

export interface RankBoardVm {
  rows: BoardRowVm[]
  /** 趋势柱透明度（5 根，从新到旧） */
  sparkOpacity: number[]
  showEmpty: boolean
  emptyText: string
  /** 榜单总人数（已格式化，页脚文案用） */
  total: string
  page: number
  totalPages: number
  pageButtons: number[]
}

defineProps<{ vm: RankBoardVm }>()
const emit = defineEmits<{ goPage: [page: number] }>()
</script>

<template>
  <section class="board">
    <header class="board__head">
      <span class="board__th board__th--rank">排名</span>
      <span class="board__th board__th--name">召唤师</span>
      <span class="board__th board__th--tier">段位</span>
      <span class="board__th board__th--lp">LP</span>
      <span class="board__th board__th--wr">胜率</span>
      <span class="board__th board__th--games">场次</span>
      <span class="board__th board__th--spark">趋势</span>
    </header>

    <!-- 设计稿（当前版）「已知问题 1」：行区 clip + 3px 滚动条，最后一行不再被切 -->
    <div class="board__rows">
      <div v-for="row in vm.rows" :key="row.puuid" class="board__row">
        <span class="board__rank">{{ row.rank }}</span>
        <div class="board__summoner">
          <Avatar
            :size="36"
            :radius="11"
            :initial="row.initial"
            :color="row.color"
            :src="row.iconSrc"
            :alt="row.name" />
          <div class="board__names">
            <span class="board__name">{{ row.name }}</span>
            <span class="board__tag">{{ row.tag }}</span>
          </div>
        </div>
        <div class="board__tier" :style="{ color: row.tierColor }">
          <AppIcon name="gem" :size="13" />
          <span class="board__tier-text">{{ row.tierLabel }}</span>
        </div>
        <span class="board__lp">{{ row.lp }}</span>
        <span class="board__wr">{{ row.winRate }}%</span>
        <span class="board__games">{{ row.games }}</span>
        <div class="board__spark">
          <span
            v-for="(bar, index) in row.spark"
            :key="index"
            class="board__bar"
            :style="{ height: `${bar}px`, opacity: vm.sparkOpacity[index] }" />
        </div>
      </div>
    </div>

    <!-- 空状态：该队列没有天梯（大乱斗）/ 榜单没拉到 -->
    <div v-if="vm.showEmpty" class="board__empty">
      <AppIcon name="bar-chart-3" :size="18" />
      <span>{{ vm.emptyText }}</span>
    </div>

    <span v-if="!vm.showEmpty" class="board__grow" />

    <footer v-if="vm.total" class="board__foot">
      <span class="board__info">
        榜单数据 · 王者 / 宗师 / 大师 按 LP 合并 · 共
        {{ vm.total }} 人 · 客户端实时
      </span>
      <span class="board__grow" />
      <button
        class="board__pager board__pager--icon"
        type="button"
        :disabled="vm.page <= 1"
        @click="emit('goPage', vm.page - 1)">
        <AppIcon name="chevron-left" :size="15" />
      </button>
      <button
        v-for="index in vm.pageButtons"
        :key="index"
        class="board__pager"
        :class="{ 'board__pager--active': index === vm.page }"
        type="button"
        @click="emit('goPage', index)">
        {{ index }}
      </button>
      <button
        class="board__pager board__pager--icon"
        type="button"
        :disabled="vm.page >= vm.totalPages"
        @click="emit('goPage', vm.page + 1)">
        <AppIcon name="chevron-right" :size="15" />
      </button>
    </footer>
  </section>
</template>

<style scoped>
.board {
  flex: 1 0 auto;
  display: flex;
  flex-direction: column;
  border-radius: var(--r-xl);
  background: var(--glass);
  border: 1px solid var(--border);
  overflow: hidden;
}

.board__rows {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--text-muted) var(--bg-panel);
}

.board__rows::-webkit-scrollbar {
  width: 3px;
}

.board__rows::-webkit-scrollbar-track {
  background: var(--bg-panel);
  border-radius: 2px;
}

.board__rows::-webkit-scrollbar-thumb {
  background: var(--text-muted);
  border-radius: 2px;
}

.board__head {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 13px 20px;
  background: var(--bg-elevated);
  border-bottom: 1px solid var(--border);
}

.board__th {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-muted);
}

.board__row {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 8px 20px;
  border-bottom: 1px solid var(--border);
}

.board__th--rank,
.board__rank {
  flex: none;
  width: 56px;
  text-align: center;
}

.board__th--name,
.board__summoner {
  flex: 1;
  min-width: 0;
}

.board__th--tier,
.board__tier {
  flex: none;
  width: 110px;
}

.board__th--lp,
.board__lp {
  flex: none;
  width: 96px;
  text-align: right;
}

.board__th--wr,
.board__wr {
  flex: none;
  width: 84px;
  text-align: right;
}

.board__th--games,
.board__games {
  flex: none;
  width: 88px;
  text-align: right;
}

.board__th--spark,
.board__spark {
  flex: none;
  width: 90px;
}

.board__th--spark {
  text-align: right;
}

.board__rank {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-muted);
}

.board__summoner {
  display: flex;
  align-items: center;
  gap: 12px;
}

.board__names {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.board__name {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.board__tag {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

.board__tier {
  display: flex;
  align-items: center;
  gap: 7px;
}

.board__tier-text {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 500;
  white-space: nowrap;
}

.board__lp {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-primary);
}

.board__wr {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--win);
}

.board__games {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
}

.board__spark {
  height: 24px;
  display: flex;
  align-items: flex-end;
  justify-content: flex-end;
  gap: 4px;
}

.board__bar {
  width: 6px;
  border-radius: 2px;
  background: var(--blade);
}

.board__empty {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 40px 20px;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

.board__grow {
  flex: 1;
}

.board__foot {
  display: flex;
  align-items: center;
  padding: 13px 20px;
  background: var(--bg-elevated);
  border-top: 1px solid var(--border);
}

.board__info {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

.board__pager {
  flex: none;
  width: 30px;
  height: 30px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--r-sm);
  background: var(--bg-panel);
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-secondary);
}

.board__pager--icon {
  color: var(--text-muted);
}

.board__pager:disabled {
  cursor: default;
}

.board__pager--active {
  background: var(--blade);
  color: #fff;
}
</style>

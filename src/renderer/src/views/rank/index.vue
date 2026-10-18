<script setup lang="ts">
import { computed, ref } from 'vue'
import SectionHeader from '@renderer/components/ui/SectionHeader.vue'
import Segmented from '@renderer/components/ui/Segmented.vue'
import StatusCard from '@renderer/components/ui/StatusCard.vue'
import RankPodium from '@renderer/business/rank/RankPodium.vue'
import RankBoard from '@renderer/business/rank/RankBoard.vue'
import MyRankCard from '@renderer/business/rank/MyRankCard.vue'
import TierDistributionCard from '@renderer/business/rank/TierDistributionCard.vue'
import type { PodiumEntryVm } from '@renderer/business/rank/RankPodium.vue'
import type { RankBoardVm } from '@renderer/business/rank/RankBoard.vue'
import type { MyRankVm } from '@renderer/business/rank/MyRankCard.vue'
import { useLadder } from '@renderer/business/rank/useLadder'
import { useRankCards } from '@renderer/business/rank/useRankCards'
import { useFriendTiers } from '@renderer/business/rank/useFriendTiers'
import type { SegmentOption } from '@renderer/components/ui/types'
import { useConnection } from '@renderer/utils/connection'
import { groupNumber } from '@renderer/utils/format'

/** 设计稿顶栏里的 单双排 / 灵活组排 / 大乱斗（顶栏由 layout 提供，这里放进内容区） */
const QUEUES: SegmentOption[] = [
  { label: '单双排', value: 'solo' },
  { label: '灵活组排', value: 'flex' },
  { label: '大乱斗', value: 'aram' }
]
const queue = ref<string | number>('solo')
const page = ref(1)

/* 榜单数据 / 我的排名数值 / 好友段位分布，分别抽到 business/rank/use*.ts */
const {
  rows,
  visibleRows,
  podium,
  pageButtons,
  totalPages,
  showEmpty,
  emptyText,
  myRankDisplay,
  friendRows,
  tierColor,
  tierLabelOf,
  SPARK_OPACITY
} = useLadder({ queue, page })

const { platformName, myInfoText, myWinRate, myGoal, myGoalFill } = useRankCards({ queue })

const { tierDistribution } = useFriendTiers({ friendRows })

/* ---------------- 未连接态（设计稿 D6h8C） ---------------- */

/**
 * LCU 未连接时整页只显示状态卡：榜单、我的排名、段位分布都要连上客户端才有值。
 * `checking`（正在发现客户端）走加载态，避免刚启动就报「未检测到客户端」。
 */
const { connected, checking, error, reconnect, pickInstallPath } = useConnection()

/** StatusCard 抛出的动作 key：reconnect / pick-path（其余 key 本页没有） */
/* ---------------- 抽到 business/rank/ 四个组件的视图模型 ---------------- */

const podiumVm = computed<PodiumEntryVm[]>(() =>
  podium.value.map((entry) => ({
    puuid: entry.puuid,
    rank: entry.rank,
    name: entry.name,
    initial: entry.initial,
    color: entry.color,
    iconSrc: entry.iconSrc,
    tierLabel: tierLabelOf(entry),
    tierColor: tierColor(entry.tier),
    lp: groupNumber(entry.lp),
    winRate: entry.winRate,
    games: groupNumber(entry.games)
  }))
)

const boardVm = computed<RankBoardVm>(() => ({
  rows: visibleRows.value.map((row) => ({
    puuid: row.puuid,
    rank: row.rank,
    name: row.name,
    tag: row.tag,
    initial: row.initial,
    color: row.color,
    iconSrc: row.iconSrc,
    tierLabel: tierLabelOf(row),
    tierColor: tierColor(row.tier),
    lp: groupNumber(row.lp),
    winRate: row.winRate,
    games: groupNumber(row.games),
    spark: row.spark
  })),
  sparkOpacity: SPARK_OPACITY,
  showEmpty: showEmpty.value,
  emptyText: emptyText.value,
  total: groupNumber(rows.value.length),
  page: page.value,
  totalPages: totalPages.value,
  pageButtons: pageButtons.value
}))

const myRankVm = computed<MyRankVm>(() => ({
  platformName: platformName.value,
  rankText: myRankDisplay.value.rank === null ? '—' : groupNumber(myRankDisplay.value.rank),
  percentile: myRankDisplay.value.percentile,
  infoText: myInfoText.value,
  winRate: myWinRate.value,
  goal: myGoal.value,
  goalFill: myGoalFill.value
}))

async function onStatusAction(key: string): Promise<void> {
  if (key === 'reconnect') await reconnect()
  if (key === 'pick-path') await pickInstallPath()
}
</script>

<template>
  <div class="page" :class="{ 'page--status': !connected }">
    <!-- 未连接态（设计稿 D6h8C）：整页覆盖，下面的榜单与右栏不渲染 -->
    <StatusCard
      v-if="!connected"
      :state="checking ? 'loading' : 'disconnected'"
      :sub="error || undefined"
      @action="onStatusAction" />

    <template v-else>
      <div class="page__left">
        <!-- Podium：前三名（真实巅峰榜的前 3） -->
        <RankPodium :entries="podiumVm" />

        <!-- 队列筛选：设计稿在顶栏，顶栏由 layout 统一提供，这里落在内容区 -->
        <SectionHeader title="巅峰榜单">
          <Segmented v-model="queue" :options="QUEUES" />
        </SectionHeader>

        <!-- Leaderboard -->
        <RankBoard :vm="boardVm" @go-page="page = $event" />
      </div>

      <!-- RightRail -->
      <aside class="page__rail">
        <!-- MyRank：段位 / LP / 胜率 / 名次走真实数据 -->
        <MyRankCard :vm="myRankVm" />

        <!-- TierDistribution：好友段位分布（全服分布没有接口，见 tierDistribution 注释） -->
        <TierDistributionCard :rows="tierDistribution" />
      </aside>
    </template>
  </div>
</template>

<style scoped>
/* 对应设计稿 Content: gap 20 */
.page {
  flex: 1;
  display: flex;
  gap: 20px;
  min-width: 0;
}
/* 未连接态（设计稿 D6h8C）：整页只剩一张状态卡，撑满内容区宽度 */
.page--status {
  flex-direction: column;
  gap: 16px;
}
.page__left {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.page__rail {
  flex: none;
  width: 280px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

/* ---------- Podium ---------- */
.podium {
  display: flex;
  align-items: flex-end;
  gap: 16px;
}
.podium__card {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 18px;
  border-radius: var(--r-xl);
  background: var(--glass);
  border: 1px solid var(--border);
}
.podium__card--first {
  gap: 12px;
  padding: 24px;
  border-color: var(--blade-gold);
}
.podium__medal {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: var(--bg-hover);
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  font-weight: 700;
  color: var(--text-secondary);
}
.podium__card--first .podium__medal {
  width: 34px;
  height: 34px;
  background: var(--blade-gold);
  color: var(--bg-app);
  font-size: var(--fs-base);
}
.podium__name {
  font-family: var(--font-cn);
  font-size: var(--fs-sm);
  font-weight: 700;
  color: var(--text-primary);
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.podium__card--first .podium__name {
  font-size: var(--fs-base);
}
.podium__tier :deep(.chip__text) {
  font-weight: 600;
}
.podium__lp {
  display: flex;
  align-items: flex-end;
  gap: 4px;
}
.podium__lp-value {
  font-family: var(--font-body);
  font-size: var(--fs-xl);
  font-weight: 700;
  color: var(--text-primary);
}
.podium__card--first .podium__lp-value {
  font-size: var(--fs-xl);
  color: var(--blade-gold);
}
.podium__lp-unit {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.podium__meta {
  display: flex;
  align-items: center;
  gap: 8px;
}
.podium__wr {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--win);
}
.podium__sep {
  width: 1px;
  height: 10px;
  background: var(--border);
}
.podium__games {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

/* ---------- Leaderboard ---------- */
/* 设计稿 Leaderboard 是 fill_container + 内部 Grow：有富余高度时撑满，不够时按内容高度（不裁切） */
.board {
  flex: 1 0 auto;
  display: flex;
  flex-direction: column;
  border-radius: var(--r-xl);
  background: var(--glass);
  border: 1px solid var(--border);
  overflow: hidden;
}
/* 行区：clip + 3px 滚动条（设计稿「已知问题 1」的建议做法） */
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
/* 空状态：LCU 没有该队列的天梯（大乱斗）/ 榜单没拉到。设计稿没有这一块，沿用弱化文字 */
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
/* 设计稿 TableFoot 没有 gap：翻页按钮是紧贴的一组 */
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

/* ---------- MyRank ---------- */
.myrank {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 18px;
  border-radius: var(--r-xl);
  background: var(--glass);
  border: 1px solid var(--blade);
}
.myrank__head,
.myrank__rank,
.myrank__info,
.myrank__goal-labels {
  display: flex;
  align-items: center;
}
.myrank__rank {
  align-items: flex-end;
  gap: 6px;
}
.myrank__grow {
  flex: 1;
}
.myrank__title {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 700;
  color: var(--text-primary);
}
.myrank__scope {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.myrank__hash {
  font-family: var(--font-body);
  font-size: var(--fs-sm);
  font-weight: 700;
  color: var(--text-muted);
}
.myrank__num {
  font-family: var(--font-body);
  font-size: var(--fs-xl);
  font-weight: 700;
  color: var(--blade-strong);
}
.myrank__pct {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--blade-gold);
}
.myrank__info {
  gap: 8px;
  padding: 8px 10px;
  border-radius: var(--r-md);
  background: var(--bg-elevated);
}
.myrank__gem {
  color: var(--blade-strong);
}
.myrank__tier {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-primary);
}
.myrank__wr {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--win);
}
.myrank__goal {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.myrank__goal-l {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.myrank__goal-r {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--blade-strong);
}
.myrank__track {
  width: 100%;
  height: 6px;
  border-radius: 3px;
  background: var(--bg-hover);
  overflow: hidden;
}
.myrank__fill {
  height: 100%;
  border-radius: 3px;
  background: var(--blade);
}

/* ---------- TierDistribution ---------- */
.dist {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 18px;
  border-radius: var(--r-xl);
  background: var(--glass);
  border: 1px solid var(--border);
}
.dist__head,
.dist__row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.dist__grow {
  flex: 1;
}
.dist__title {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 700;
  color: var(--text-primary);
}
.dist__sub {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.dist__tier {
  flex: none;
  width: 44px;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
}
.dist__bar {
  flex: none;
  width: 138px;
  height: 6px;
  border-radius: 3px;
  background: var(--bg-hover);
  overflow: hidden;
}
.dist__fill {
  display: block;
  height: 100%;
  border-radius: 3px;
}
.dist__pct {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
}
.dist__empty {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
</style>

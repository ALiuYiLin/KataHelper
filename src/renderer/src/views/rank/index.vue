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

<style scoped src="./rank.css"></style>

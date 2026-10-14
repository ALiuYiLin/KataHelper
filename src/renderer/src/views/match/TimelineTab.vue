<script setup lang="ts">
/**
 * 「时间线」Tab —— **设计稿里没有这一页**，按设计语言自建。
 *
 * 选择：用 `GET /lol-match-history/v1/game-timelines/{gameId}` 的**真实数据**画简单图表，
 * 而不是摆一个空状态 —— 实测这条接口对本机最近 21 局都返回了每分钟的帧（33/31/30… 帧），
 * 所以「经济差曲线 + 完整事件流」都能真；只有在接口没给数据时才退回 `StatusCard` 的 `empty`。
 *
 * 事件类型实测只有 CHAMPION_KILL / ELITE_MONSTER_KILL / BUILDING_KILL，
 * 所以这里也不会有技能加点、购买装备这类事件（那两项在 LCU 对局数据里根本不存在）。
 */
import { computed } from 'vue'
import GlassCard from '@renderer/components/ui/GlassCard.vue'
import StatusCard from '@renderer/components/ui/StatusCard.vue'
import EventFeed from './EventFeed.vue'
import GoldCurve from './GoldCurve.vue'
import type { EventRow, GoldCurvePoint } from './types'

const props = defineProps<{
  goldCurve: GoldCurvePoint[]
  allEvents: EventRow[]
  eventCount: number
  hasTimeline: boolean
}>()

const emit = defineEmits<{ reload: [] }>()

/** StatusCard 的 empty 预设带「刷新战绩」按钮，这里借它重新拉一次详情 */
function onEmptyAction(key: string): void {
  if (key === 'refresh') emit('reload')
}

const emptySub = computed(
  () =>
    'LCU 的时间线接口（game-timelines）没有返回这一局的数据，经济差曲线和事件流都依赖它。' +
    `这一局一共拿到 ${props.eventCount} 个事件。`
)
</script>

<template>
  <div class="timeline">
    <template v-if="hasTimeline">
      <GoldCurve :points="goldCurve" :plot-height="120" />

      <GlassCard :padding="16" :gap="10" :radius="16" class="timeline__card">
        <template #header>
          <span class="card__title">目标与事件 · 完整时间线</span>
          <span class="card__spacer" />
          <span class="card__value tnum">{{ eventCount }} 个事件</span>
        </template>
        <EventFeed :events="allEvents" scroll />
      </GlassCard>
    </template>

    <StatusCard
      v-else
      state="empty"
      title="这一局没有时间线数据"
      :sub="emptySub"
      @action="onEmptyAction" />
  </div>
</template>

<style scoped>
.timeline {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.timeline__card {
  flex: 1;
  min-height: 0;
}
.card__title {
  font-family: var(--font-cn);
  font-size: 12px;
  font-weight: 600;
  color: var(--text-primary);
}
.card__spacer {
  flex: 1;
}
.card__value {
  font-family: var(--font-body);
  font-size: 11px;
  font-weight: 600;
  color: var(--text-secondary);
}
</style>

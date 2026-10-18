<script setup lang="ts">
/** 战绩页右栏（设计稿 RightRail：常用英雄 / 最近队友 / 近 7 日 LP 变化）。 */
import Avatar from '@renderer/components/ui/Avatar.vue'
import type { MiniBar } from '@renderer/components/ui/types'
import GlassCard from '@renderer/components/ui/GlassCard.vue'
import MiniBarChart from '@renderer/components/ui/MiniBarChart.vue'
import ProgressRow from '@renderer/components/ui/ProgressRow.vue'

export interface RailVm {
  topChampions: Array<{ name: string; icon?: string; games: number; percent: number }>
  recentMates: Array<{ puuid: string; name: string; wins: number; losses: number }>
  viewingOther: boolean
  lpDeltaText: string
  lpDeltaUnit: string
  lpBars: MiniBar[]
}

defineProps<{ vm: RailVm }>()
</script>

<template>
  <!-- RightRail；未连接时不渲染（避免在拿不到数据时报错） -->
  <aside class="page__rail">
    <GlassCard title="常用英雄" action="全部">
      <ProgressRow
        v-for="champion in vm.topChampions"
        :key="champion.name"
        :name="champion.name"
        :initial="champion.name.slice(0, 1)"
        :src="champion.icon"
        :games="`${champion.games} 场`"
        :percent="champion.percent"
        :tone="champion.percent >= 50 ? 'win' : 'loss'" />
      <p v-if="!vm.topChampions.length" class="rail__empty">暂无数据</p>
    </GlassCard>

    <GlassCard title="最近队友" action="查看全部">
      <div v-for="mate in vm.recentMates" :key="mate.puuid" class="mate">
        <Avatar :size="30" :radius="9" :initial="mate.name.slice(0, 1) || '?'" />
        <div class="mate__info">
          <div class="mate__name-row">
            <span class="mate__name">{{ mate.name }}</span>
            <span class="mate__tag">组队</span>
          </div>
          <span class="mate__rec">{{ mate.wins }} 胜 {{ mate.losses }} 负</span>
        </div>
      </div>
      <p v-if="!vm.recentMates.length" class="rail__empty">暂无数据</p>
    </GlassCard>

    <!-- LP 变化是「本机自己攒的历史」：LCU 没有别人的 LP 历史接口，所以看别人时留空状态 -->
    <GlassCard v-if="!vm.viewingOther" title="近 7 日 LP 变化">
      <div class="lp">
        <span class="lp__delta">{{ vm.lpDeltaText }}</span>
        <span class="lp__unit">{{ vm.lpDeltaUnit }}</span>
      </div>
      <MiniBarChart :bars="vm.lpBars" />
    </GlassCard>
    <GlassCard v-else title="近 7 日 LP 变化">
      <p class="rail__empty">LP 变化是本机自己累计的历史记录，只能查看自己的。</p>
    </GlassCard>
  </aside>
</template>

<style scoped>
.rail__empty {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

.mate {
  display: flex;
  align-items: center;
  gap: 12px;
}

.mate__info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.mate__name-row {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.mate__name {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mate__tag {
  flex: none;
  padding: 2px 6px;
  border-radius: 5px;
  background: var(--blade-soft);
  color: var(--blade-strong);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
}

.mate__rec {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

.lp {
  display: flex;
  align-items: flex-end;
  gap: 8px;
}

.lp__delta {
  font-family: var(--font-body);
  font-size: var(--fs-xl);
  font-weight: 700;
  color: var(--win);
}

.lp__unit {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
</style>

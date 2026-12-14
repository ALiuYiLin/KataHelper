<script setup lang="ts">
/** 战绩页右栏（设计稿 RightRail：常用英雄 / 最近队友 / 近 7 日 LP 变化）。 */
import Avatar from '@renderer/components/ui/Avatar.vue'
import type { MiniBar } from '@renderer/components/ui/types'
import GlassCard from '@renderer/components/ui/GlassCard.vue'
import MiniBarChart from '@renderer/components/ui/MiniBarChart.vue'
import ProgressRow from '@renderer/components/ui/ProgressRow.vue'

export interface RailVm {
  topChampions: Array<{ name: string; icon?: string; games: number; percent: number }>
  recentMates: Array<{ puuid: string; name: string; icon?: string; wins: number; losses: number }>
  viewingOther: boolean
  lpDeltaText: string
  lpDeltaUnit: string
  lpBars: MiniBar[]
}

defineProps<{ vm: RailVm }>()
</script>

<template>
  <!-- RightRail；未连接时不渲染（避免在拿不到数据时报错） -->
  <aside class="page__rail flex w-[288px] flex-none flex-col gap-4">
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
      <p v-if="!vm.topChampions.length" class="rail__empty font-cjk text-xs text-subtle">
        暂无数据
      </p>
    </GlassCard>

    <GlassCard title="最近队友" action="查看全部">
      <div v-for="mate in vm.recentMates" :key="mate.puuid" class="mate flex items-center gap-3">
        <Avatar :size="30" :radius="9" :initial="mate.name.slice(0, 1) || '?'" :src="mate.icon" />
        <div class="mate__info flex min-w-0 flex-1 flex-col gap-0.5">
          <div class="mate__name-row flex min-w-0 items-center gap-[6px]">
            <span
              class="mate__name overflow-hidden text-ellipsis whitespace-nowrap font-cjk text-xs font-semibold text-foreground">
              {{ mate.name }}
            </span>
            <span
              class="mate__tag flex-none rounded-[5px] bg-accent-soft px-[6px] py-[2px] font-cjk text-xs font-semibold text-accent-strong">
              组队
            </span>
          </div>
          <span class="mate__rec font-cjk text-xs text-subtle">
            {{ mate.wins }} 胜 {{ mate.losses }} 负
          </span>
        </div>
      </div>
      <p v-if="!vm.recentMates.length" class="rail__empty font-cjk text-xs text-subtle">暂无数据</p>
    </GlassCard>

    <!-- LP 变化是「本机自己攒的历史」：LCU 没有别人的 LP 历史接口，所以看别人时留空状态 -->
    <GlassCard v-if="!vm.viewingOther" title="近 7 日 LP 变化">
      <div class="lp flex items-end gap-2">
        <span class="lp__delta font-sans text-xl font-bold text-win">{{ vm.lpDeltaText }}</span>
        <span class="lp__unit font-cjk text-xs text-subtle">{{ vm.lpDeltaUnit }}</span>
      </div>
      <MiniBarChart :bars="vm.lpBars" />
    </GlassCard>
    <GlassCard v-else title="近 7 日 LP 变化">
      <p class="rail__empty font-cjk text-xs text-subtle">
        LP 变化是本机自己累计的历史记录，只能查看自己的。
      </p>
    </GlassCard>
  </aside>
</template>

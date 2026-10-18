<script setup lang="ts">
/** 我的排名（设计稿 MyRank）：名次 / 百分位 / 段位与胜率 / 距离下一段位的进度条。 */
import AppIcon from '@renderer/components/AppIcon.vue'

export interface MyRankVm {
  platformName: string
  /** 已经格式化好的名次（null → 显示 —） */
  rankText: string
  percentile: string
  infoText: string
  winRate: string
  goal: { label: string; needed: number | null } | null
  goalFill: number
}

defineProps<{ vm: MyRankVm }>()
</script>

<template>
  <section class="myrank">
    <div class="myrank__head">
      <span class="myrank__title">我的排名</span>
      <span class="myrank__grow" />
      <span class="myrank__scope">{{ vm.platformName }}</span>
    </div>
    <div class="myrank__rank">
      <span class="myrank__hash">#</span>
      <span class="myrank__num">
        {{ vm.rankText }}
      </span>
      <span class="myrank__grow" />
      <span class="myrank__pct">{{ vm.percentile }}</span>
    </div>
    <div class="myrank__info">
      <AppIcon name="gem" :size="14" class="myrank__gem" />
      <span class="myrank__tier">{{ vm.infoText }}</span>
      <span class="myrank__grow" />
      <span class="myrank__wr">{{ vm.winRate }}</span>
    </div>
    <div v-if="vm.goal" class="myrank__goal">
      <div class="myrank__goal-labels">
        <span class="myrank__goal-l">距离{{ vm.goal.label }}</span>
        <span class="myrank__grow" />
        <span v-if="vm.goal.needed !== null" class="myrank__goal-r">
          还需 {{ vm.goal.needed }} LP
        </span>
      </div>
      <div class="myrank__track">
        <div class="myrank__fill" :style="{ width: `${vm.goalFill}%` }" />
      </div>
    </div>
  </section>
</template>

<style scoped>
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
</style>

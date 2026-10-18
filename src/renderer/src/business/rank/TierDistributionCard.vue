<script setup lang="ts">
/** 段位分布（设计稿 TierDistribution）：好友段位占比，数字全是真的（样本是好友）。 */
export interface DistributionRow {
  tier: string
  percent: string
  width: number
  color: string
}

defineProps<{ rows: DistributionRow[] }>()
</script>

<template>
  <section class="dist">
    <div class="dist__head">
      <span class="dist__title">段位分布</span>
      <span class="dist__grow" />
      <span class="dist__sub">好友占比</span>
    </div>
    <div v-for="row in rows" :key="row.tier" class="dist__row">
      <span class="dist__tier">{{ row.tier }}</span>
      <span class="dist__bar">
        <span class="dist__fill" :style="{ width: `${row.width}px`, background: row.color }" />
      </span>
      <span class="dist__grow" />
      <span class="dist__pct">{{ row.percent }}</span>
    </div>
    <p v-if="!rows.length" class="dist__empty">暂无好友段位数据</p>
  </section>
</template>

<style scoped>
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

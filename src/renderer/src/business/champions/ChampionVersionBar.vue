<script setup lang="ts">
/** 版本摘要条（设计稿 VersionSummary）：当前版本 + 四条指标。 */
export interface VersionMetric {
  label: string
  value: string
  muted?: boolean
}

defineProps<{ versionText: string; metrics: VersionMetric[] }>()
</script>

<template>
  <section class="version">
    <div class="version__badge">
      <span class="version__badge-label">当前版本</span>
      <span class="version__badge-value">{{ versionText }}</span>
    </div>
    <template v-for="(metric, index) in metrics" :key="metric.label">
      <span v-if="index" class="version__sep" />
      <div class="version__metric">
        <span class="version__metric-label">{{ metric.label }}</span>
        <span
          class="version__metric-value"
          :class="{ 'version__metric-value--muted': metric.muted }">
          {{ metric.value }}
        </span>
      </div>
    </template>
  </section>
</template>

<style scoped>
.version {
  flex: none;
  display: flex;
  align-items: center;
  gap: 20px;
  padding: 14px 20px;
  border-radius: 16px;
  background: var(--glass);
  border: 1px solid var(--border);
  backdrop-filter: blur(10px);
}

.version__badge {
  flex: none;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 14px;
  border-radius: 10px;
  background: var(--blade-gradient);
}

.version__badge-label {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: #fff;
  opacity: 0.85;
}

.version__badge-value {
  font-family: var(--font-body);
  font-size: var(--fs-sm);
  font-weight: 700;
  color: #fff;
}

.version__metric {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.version__metric-label {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

.version__metric-value {
  font-family: var(--font-body);
  font-size: var(--fs-sm);
  font-weight: 700;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.version__metric-value--muted {
  color: var(--text-secondary);
}

.version__sep {
  flex: none;
  width: 1px;
  height: 30px;
  background: var(--border);
}
</style>

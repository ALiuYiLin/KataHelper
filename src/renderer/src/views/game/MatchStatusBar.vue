<script setup lang="ts">
/**
 * 对局状态条（设计稿 MatchStatus）：队列名 + 四段阶段进度 + 剩余秒数。
 */
import AppIcon from '@renderer/components/AppIcon.vue'

defineProps<{
  queueLabel: string
  queueSub: string
  steps: readonly string[]
  activeStep: number
  timerText: string
}>()
</script>

<template>
  <section class="status">
    <div class="status__queue">
      <span class="status__queue-name">{{ queueLabel }}</span>
      <span class="status__queue-sub">{{ queueSub }}</span>
    </div>
    <span class="status__vdiv" />
    <div class="status__steps">
      <div v-for="(step, index) in steps" :key="step" class="status__step">
        <AppIcon
          v-if="index < activeStep"
          name="circle-check"
          :size="15"
          class="status__step-done" />
        <span
          v-else
          class="status__step-dot"
          :class="{ 'status__step-dot--next': index === activeStep }" />
        <span
          class="status__step-label"
          :class="{ 'status__step-label--active': index === activeStep }">
          {{ step }}
        </span>
      </div>
    </div>
    <span class="status__flex" />
    <div class="status__timer">
      <span class="status__timer-label">剩余</span>
      <span class="status__timer-value">{{ timerText }}</span>
      <span class="status__timer-unit">秒</span>
    </div>
  </section>
</template>

<style scoped>
.status {
  flex: none;
  display: flex;
  align-items: center;
  gap: 18px;
  padding: 12px 20px;
  border-radius: 16px;
  background: var(--glass);
  border: 1px solid var(--border);
}

.status__queue {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.status__queue-name {
  font-family: var(--font-cn);
  font-size: var(--fs-sm);
  font-weight: 700;
  color: var(--text-primary);
}

.status__queue-sub {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

.status__vdiv {
  width: 1px;
  height: 34px;
  background: var(--border);
}

.status__steps {
  display: flex;
  align-items: center;
  gap: 20px;
}

.status__step {
  display: flex;
  align-items: center;
  gap: 7px;
}

.status__step-done {
  color: var(--win);
}

.status__step-dot {
  width: 15px;
  height: 15px;
  border-radius: 50%;
  background: var(--text-muted);
}

.status__step-dot--next {
  background: var(--blade);
}

.status__step-label {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

.status__step-label--active {
  font-weight: 500;
  color: var(--text-secondary);
}

.status__flex {
  flex: 1;
}

.status__timer {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 16px;
  border-radius: 12px;
  background: var(--bg-elevated);
}

.status__timer-label {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

.status__timer-value {
  font-family: var(--font-body);
  font-size: var(--fs-xl);
  font-weight: 700;
  color: var(--text-primary);
}

.status__timer-unit {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
}
</style>

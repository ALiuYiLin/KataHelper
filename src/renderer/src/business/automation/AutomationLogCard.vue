<script setup lang="ts">
/** 运行日志卡（设计稿 RightRail 第二张）：连接状态 + 真实端口 + 活动日志。 */
import GlassCard from '@renderer/components/ui/GlassCard.vue'

export interface LogEntry {
  text: string
  time: string
  tone: string
}

export interface AutomationLogVm {
  connected: boolean
  appPort: number | string | null | undefined
  error?: string
  entries: LogEntry[]
}

defineProps<{ vm: AutomationLogVm }>()
const emit = defineEmits<{ clear: [] }>()
</script>

<template>
  <GlassCard class="log-card" :padding="18" :gap="10">
    <template #header>
      <span class="card-head__title">运行日志</span>
      <span class="card-head__spacer" />
      <button class="card-head__action" type="button" @click="emit('clear')">清空</button>
    </template>

    <!-- 连接 / 权限：真实数据 -->
    <div class="status">
      <span class="status__dot" :class="{ 'status__dot--off': !vm.connected }" />
      <span class="status__text">{{ vm.connected ? '已连接客户端' : '未连接客户端' }}</span>
      <span class="status__meta">
        {{ vm.appPort ? `LCU · 端口 ${vm.appPort}` : 'LCU · 未获取端口' }}
      </span>
    </div>
    <p v-if="vm.error" class="status__error">{{ vm.error }}</p>

    <div v-for="(entry, index) in vm.entries" :key="index" class="log">
      <span class="log__dot" :class="`log__dot--${entry.tone}`" />
      <span class="log__text">{{ entry.text }}</span>
      <span class="log__time">{{ entry.time }}</span>
    </div>
  </GlassCard>
</template>

<style scoped>
.card-head {
  display: flex;
  align-items: center;
  width: 100%;
  min-height: 18px;
}

.card-head__title {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 700;
  color: var(--text-primary);
}

.card-head__spacer {
  flex: 1;
}

.card-head__sub {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

.card-head__action {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--blade-strong);
}

.card-head__action:hover {
  text-decoration: underline;
}

.card-head__action:disabled {
  opacity: 0.6;
}

.log-card {
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.status {
  flex: none;
  display: flex;
  align-items: center;
  gap: 8px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--border);
}

.status__dot {
  flex: none;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--win);
}

.status__dot--off {
  background: var(--text-muted);
}

.status__text {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-primary);
}

.status__meta {
  flex: 1;
  min-width: 0;
  text-align: right;
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.status__error {
  flex: none;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  line-height: 1.5;
  color: var(--loss);
}

.log {
  flex: none;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 7px 0;
}

.log__dot {
  flex: none;
  width: 7px;
  height: 7px;
  border-radius: 50%;
}

.log__dot--win {
  background: var(--win);
}

.log__dot--blade {
  background: var(--blade);
}

.log__dot--loss {
  background: var(--loss);
}

.log__dot--muted {
  background: var(--text-muted);
}

.log__text {
  flex: 1;
  min-width: 0;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.log__time {
  flex: none;
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
</style>

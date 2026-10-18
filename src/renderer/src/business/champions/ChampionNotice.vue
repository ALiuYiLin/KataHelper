<script setup lang="ts">
/** 统计接口加载 / 失败提示条（国服统计偶尔不可用，这里必须说真实原因）。 */
import AppIcon from '@renderer/components/AppIcon.vue'

defineProps<{ error: string; loading: boolean }>()
const emit = defineEmits<{ retry: [] }>()
</script>

<template>
  <div v-if="error || loading" class="notice">
    <AppIcon :name="error ? 'ban' : 'refresh-cw'" :size="14" />
    <span class="notice__text">
      {{ error ? `国服统计接口不可用：${error}` : '正在读取国服统计…' }}
    </span>
    <span class="notice__spacer" />
    <button v-if="error" class="notice__action" type="button" @click="emit('retry')">重试</button>
  </div>
</template>

<style scoped>
.notice {
  flex: none;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 9px 14px;
  border-radius: 12px;
  background: var(--bg-panel);
  border: 1px solid var(--border);
  color: var(--text-muted);
}

.notice__text {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
}

.notice__spacer {
  flex: 1;
}

.notice__action {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--blade-strong);
}
</style>

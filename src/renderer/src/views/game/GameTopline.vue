<script setup lang="ts">
/**
 * 对局助手顶栏（设计稿 TopBar 的阶段胶囊 + 悬浮小窗入口 + 自动接受开关）。
 *
 * 布局层的 TopBar 不承载业务，阶段胶囊与自动接受开关放在内容区顶部。
 */
import AppIcon from '@renderer/components/AppIcon.vue'

defineProps<{
  phaseChip: string
  autoAcceptHint: string
  autoAccept: boolean
  autoAcceptMessage: string
  autoAcceptFailed: boolean
}>()
const emit = defineEmits<{ openOverlay: []; toggleAutoAccept: [] }>()
</script>

<template>
  <div class="topline">
    <div class="topline__phase">
      <span class="topline__pulse" />
      <span class="topline__phase-text">{{ phaseChip }}</span>
    </div>
    <span class="topline__flex" />
    <button
      class="topline__overlay"
      type="button"
      title="打开悬浮小窗（符文推荐 / 推荐出装）"
      @click="emit('openOverlay')">
      <AppIcon name="external-link" :size="12" />
      <span>悬浮小窗</span>
    </button>
    <div class="topline__auto" :title="autoAcceptHint">
      <span class="topline__auto-label">自动接受对局</span>
      <span class="topline__auto-hint">{{ autoAcceptHint }}</span>
      <span
        class="topline__knob"
        :class="{ 'topline__knob--on': autoAccept }"
        role="switch"
        :aria-checked="autoAccept"
        :aria-label="autoAcceptHint"
        @click="emit('toggleAutoAccept')">
        <span class="topline__knob-dot" />
      </span>
      <span class="topline__auto-state">{{ autoAccept ? '开' : '关' }}</span>
      <span
        v-if="autoAcceptMessage"
        class="topline__auto-msg"
        :class="autoAcceptFailed ? 'topline__auto-msg--error' : 'topline__auto-msg--done'">
        {{ autoAcceptMessage }}
      </span>
    </div>
  </div>
</template>

<style scoped>
.topline {
  flex: none;
  display: flex;
  align-items: center;
  gap: 14px;
}

.topline__phase {
  display: flex;
  align-items: center;
  gap: 9px;
  height: 36px;
  padding: 0 14px;
  border-radius: var(--r-md);
  background: var(--blade-soft);
}

.topline__pulse {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--blade);
}

.topline__phase-text {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--blade-strong);
}

.topline__flex {
  flex: 1;
}

.topline__overlay {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 26px;
  padding: 0 10px;
  margin-right: 10px;
  border-radius: var(--r-sm);
  border: 1px solid var(--border);
  background: var(--bg-panel);
  color: var(--text-secondary);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  cursor: pointer;
}

.topline__overlay:hover {
  border-color: var(--blade);
  color: var(--text-primary);
}

.topline__auto {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 36px;
  padding: 0 6px 0 14px;
  border-radius: 18px;
  background: var(--bg-panel);
  border: 1px solid var(--border);
}

.topline__auto-label {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
}

.topline__auto-hint {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

.topline__knob {
  width: 38px;
  height: 22px;
  border-radius: 11px;
  padding: 3px;
  background: var(--bg-hover);
  display: flex;
  align-items: center;
  justify-content: flex-start;
  cursor: pointer;
}

.topline__knob--on {
  background: var(--blade);
  justify-content: flex-end;
}

.topline__knob-dot {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #fff;
}

.topline__auto-state {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--blade-strong);
}

.topline__auto-msg {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
}

.topline__auto-msg--done {
  color: var(--win);
}

.topline__auto-msg--error {
  color: var(--loss);
}
</style>

<script setup lang="ts">
/**
 * 通用按钮。
 *
 * 之前四个页面各写一套（设置页 `.ghost-btn`、快照卡 `.snap-primary/.snap-ghost`
 * `.snap-apply`、排行榜、战绩页），这里收敛成一套：
 *
 * | variant | 外观 | 用途 |
 * | --- | --- | --- |
 * | `primary` | `--accent` 实底 + 白字 | 主操作（保存当前 / 应用 / 保存快照） |
 * | `ghost` | `--bg-elevated` + 描边 + 次要文字 | 次要操作（详情 / 导出 / 取消） |
 * | `danger` | 同 ghost，文字 `--loss` | 删除 |
 *
 * 尺寸：`sm` 26（行内）· `md` 30（弹窗/卡片内）· `lg` 36（卡片标题栏主按钮）。
 */
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    variant?: 'primary' | 'ghost' | 'danger'
    size?: 'sm' | 'md' | 'lg'
    disabled?: boolean
    /** 撑满父容器宽度 */
    block?: boolean
    type?: 'button' | 'submit'
  }>(),
  { variant: 'ghost', size: 'md', disabled: false, block: false, type: 'button' }
)

defineEmits<{ click: [event: MouseEvent] }>()

const classes = computed(() => [
  'btn',
  `btn--${props.variant}`,
  `btn--${props.size}`,
  { 'btn--block': props.block }
])
</script>

<template>
  <button
    :type="type"
    class="btn-reset"
    :class="classes"
    :disabled="disabled"
    @click="$emit('click', $event)">
    <slot />
  </button>
</template>

<style scoped>
.btn-reset {
  border: none;
  background: none;
  padding: 0;
  font: inherit;
  color: inherit;
}
.btn {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border-radius: 6px;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  transition:
    background 0.15s ease,
    border-color 0.15s ease,
    color 0.15s ease;
}
.btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.btn--sm {
  height: 26px;
  min-width: 44px;
  padding: 0 9px;
}
.btn--md {
  height: 30px;
  min-width: 49px;
  padding: 0 10px;
}
.btn--lg {
  height: 36px;
  padding: 0 10px;
  border-radius: 11px;
}
.btn--block {
  width: 100%;
}

.btn--primary {
  background: var(--accent);
  color: #fff;
}
.btn--primary:hover:not(:disabled) {
  background: var(--accent-strong);
  color: #0a0d13;
}
.btn--ghost {
  border: 1px solid var(--border);
  background: var(--bg-elevated);
  color: var(--text-secondary);
}
.btn--ghost:hover:not(:disabled) {
  border-color: var(--border-strong);
  color: var(--text-primary);
}
.btn--danger {
  border: 1px solid var(--border);
  background: var(--bg-elevated);
  color: var(--loss);
}
.btn--danger:hover:not(:disabled) {
  border-color: var(--loss);
}
</style>

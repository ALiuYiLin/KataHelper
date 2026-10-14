<script setup lang="ts">
import AppIcon from '@renderer/components/AppIcon.vue'

/** 顶栏 / 卡片右上角的方形图标按钮（设计稿 36x36，圆角 10） */
withDefaults(
  defineProps<{
    icon: string
    size?: number
    iconSize?: number
    active?: boolean
    badge?: boolean
  }>(),
  { size: 36, iconSize: 16 }
)

defineEmits<{ click: [MouseEvent] }>()
</script>

<template>
  <button
    class="icon-btn no-drag"
    :class="{ 'icon-btn--active': active }"
    :style="{ width: `${size}px`, height: `${size}px` }"
    type="button"
    @click="$emit('click', $event)">
    <AppIcon :name="icon" :size="iconSize" />
    <span v-if="badge" class="icon-btn__badge" />
  </button>
</template>

<style scoped>
.icon-btn {
  position: relative;
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--r-md);
  background: var(--bg-panel);
  border: 1px solid var(--border);
  color: var(--text-secondary);
  transition:
    background 0.15s ease,
    color 0.15s ease;
}
.icon-btn:hover {
  background: var(--bg-hover);
  color: var(--text-primary);
}
.icon-btn--active {
  background: var(--blade-soft);
  color: var(--blade-strong);
  border-color: transparent;
}
.icon-btn__badge {
  position: absolute;
  top: 7px;
  right: 7px;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--loss);
}
</style>

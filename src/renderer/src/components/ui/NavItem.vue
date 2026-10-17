<script setup lang="ts">
import AppIcon from '@renderer/components/AppIcon.vue'

/** 侧栏导航项（设计稿 NavItem 组件 / ref m6dfER） */
defineProps<{
  icon: string
  label: string
  active?: boolean
}>()
</script>

<template>
  <div class="nav-item" :class="{ 'nav-item--active': active }">
    <AppIcon :name="icon" :size="18" />
    <span class="nav-item__label">{{ label }}</span>
  </div>
</template>

<style scoped>
.nav-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  border-radius: var(--r-md);
  color: var(--text-secondary);
  transition:
    background 0.15s ease,
    color 0.15s ease;
  cursor: pointer;
}
.nav-item:hover {
  background: var(--bg-hover);
}
.nav-item__label {
  font-family: var(--font-cn);
  font-size: var(--fs-sm);
  font-weight: 500;
}
/* 激活项用**当前主题的强调色**（设计稿深色/浅色是蓝色 $accent，赤刃是红色）。
   --blade-soft / --blade-strong 现在是 --accent* 的别名，所以三套主题自动跟着变。 */
.nav-item--active {
  background: var(--blade-soft);
  color: var(--blade-strong);
}
.nav-item--active .nav-item__label {
  color: var(--text-primary);
  font-weight: 600;
}
</style>

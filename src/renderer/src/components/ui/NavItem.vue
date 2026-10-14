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
  background: #ffffff0f;
}
.nav-item__label {
  font-family: var(--font-cn);
  font-size: 14px;
  font-weight: 500;
}
/* 设计稿里激活项的图标是 $accent（蓝色），但赤刃版本其余强调色都是红色，
   这里统一成赤刃强调色；想还原蓝色把 color 改成 #4C8DFF 即可。 */
.nav-item--active {
  background: var(--blade-soft);
  color: var(--blade-strong);
}
.nav-item--active .nav-item__label {
  color: var(--text-primary);
  font-weight: 600;
}
</style>

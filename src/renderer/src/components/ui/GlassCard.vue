<script setup lang="ts">
/** 玻璃卡片：设计稿右栏那种 #0B0E14C7 + #FFFFFF26 描边的面板 */
withDefaults(
  defineProps<{
    title?: string
    action?: string
    padding?: number
    gap?: number
    tone?: 'glass' | 'panel'
    radius?: number
  }>(),
  { padding: 18, gap: 14, tone: 'glass', radius: 18 }
)

defineEmits<{ action: [] }>()
</script>

<template>
  <section
    class="card"
    :class="`card--${tone}`"
    :style="{ padding: `${padding}px`, gap: `${gap}px`, borderRadius: `${radius}px` }">
    <header v-if="title || action || $slots.header" class="card__head">
      <slot name="header">
        <span class="card__title">{{ title }}</span>
        <span class="card__spacer" />
        <button v-if="action" class="card__action" type="button" @click="$emit('action')">
          {{ action }}
        </button>
      </slot>
    </header>
    <slot />
  </section>
</template>

<style scoped>
.card {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.card--glass {
  background: var(--glass-2);
  border: 1px solid var(--border-glass);
  backdrop-filter: blur(10px);
}
.card--panel {
  background: var(--bg-panel);
  border: 1px solid var(--border);
}
.card__head {
  display: flex;
  align-items: center;
  min-height: 18px;
}
.card__title {
  font-family: var(--font-cn);
  font-size: var(--fs-sm);
  font-weight: 700;
  color: var(--text-primary);
}
.card__spacer {
  flex: 1;
}
.card__action {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--blade-strong);
}
.card__action:hover {
  text-decoration: underline;
}
</style>

<script setup lang="ts">
/**
 * 设置页的卡片外壳（外观 / 常规 / 悬浮小窗 / 账号 / 权限 / 数据 / 关于 共用）。
 *
 * 为什么用 `:deep()` 而不是把 `.row` 样式复制到每个卡片里：
 * 插槽内容是**父组件**渲染的，带的是父组件的 scoped id；但它在 DOM 上是本组件的子节点，
 * 所以本组件用 `:deep(.row)` 编译出来的 `[data-v-本组件] .row` 能命中插槽内容 ——
 * 这样 `.row` / `.row__title` / `.switch` / `.select` / `.ghost-btn` 这些共用样式只写一份。
 */
import AppIcon from '@renderer/components/AppIcon.vue'

withDefaults(
  defineProps<{
    title: string
    sub?: string
    /** 标题左侧的图标名（目前只有「游戏设置快照」用） */
    icon?: string
    /** 卡片内竖向间距：16（分组多）/ 12 / 4（纯行列表） */
    gap?: 4 | 12 | 16
  }>(),
  { sub: '', icon: '', gap: 4 }
)
</script>

<template>
  <section class="scard" :style="{ gap: `${gap}px` }">
    <header class="scard__head">
      <AppIcon v-if="icon" :name="icon" :size="19" class="scard__icon" />
      <div class="scard__titles">
        <h2 class="scard__title">{{ title }}</h2>
        <p v-if="sub" class="scard__sub">{{ sub }}</p>
      </div>
      <span class="scard__flex" />
      <slot name="actions" />
    </header>
    <slot />
  </section>
</template>

<style scoped>
.scard {
  display: flex;
  flex-direction: column;
  padding: 18px;
  border-radius: var(--r-xl);
  background: var(--glass);
  border: 1px solid var(--border);
}
.scard__head {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 18px;
}
.scard__titles {
  min-width: 0;
}
.scard__title {
  margin: 0;
  font-family: var(--font-cn);
  font-size: var(--fs-lg);
  font-weight: 700;
  color: var(--text-primary);
}
.scard__sub {
  margin: 2px 0 0;
  font-family: var(--font-cn);
  font-size: var(--fs-sm);
  color: var(--text-muted);
}
.scard__flex {
  flex: 1;
}
.scard__icon {
  flex: none;
  color: var(--accent);
}

/* ---------- 共用：分组标题 / 行 / 开关 / 下拉 / 文字按钮 / 状态点 ---------- */
.scard :deep(.group-label) {
  margin: 0;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.scard :deep(.row) {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.scard :deep(.row > .row:last-child) {
  border: none;
}
.scard :deep(.row--split) {
  align-items: flex-start;
}
.scard :deep(.row--rail) {
  align-items: flex-start;
  justify-content: space-between;
}
.scard :deep(.row__text) {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.scard :deep(.row__flex) {
  flex: 1;
}
.scard :deep(.row__title) {
  margin: 0;
  font-family: var(--font-cn);
  font-size: var(--fs-sm);
  font-weight: 600;
  color: var(--text-primary);
}
.scard :deep(.row__desc) {
  margin: 0;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.scard :deep(.tag) {
  flex: none;
  display: inline-flex;
  align-items: center;
  height: 24px;
  padding: 0 9px;
  border-radius: 6px;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
}
.scard :deep(.tag--blade) {
  background: var(--accent-soft);
  color: var(--accent-strong);
}
.scard :deep(.switch) {
  flex: none;
  position: relative;
  width: 38px;
  height: 21px;
  border: none;
  border-radius: 11px;
  background: var(--bg-hover);
  cursor: pointer;
  transition: background 0.15s ease;
}
.scard :deep(.switch--on) {
  background: var(--accent);
}
.scard :deep(.switch__knob) {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 17px;
  height: 17px;
  border-radius: 50%;
  background: #fff;
  transition: transform 0.15s ease;
}
.scard :deep(.switch--on .switch__knob) {
  transform: translateX(17px);
}
.scard :deep(.select) {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 10px;
  border-radius: var(--r-sm);
  border: 1px solid var(--border);
  background: var(--bg-elevated);
}
.scard :deep(.select__value) {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
}
.scard :deep(.select__native) {
  position: absolute;
  inset: 0;
  opacity: 0;
  cursor: pointer;
}
.scard :deep(.select__caret) {
  color: var(--text-muted);
}
.scard :deep(.ghost-btn) {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 11px;
  border-radius: var(--r-sm);
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
  cursor: pointer;
  transition:
    background 0.15s ease,
    color 0.15s ease;
}
.scard :deep(.ghost-btn:hover:not(:disabled)) {
  color: var(--text-primary);
  border-color: var(--border-strong);
}
.scard :deep(.ghost-btn:disabled) {
  opacity: 0.5;
  cursor: not-allowed;
}
.scard :deep(.dot) {
  flex: none;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--win);
}
.scard :deep(.dot--off) {
  background: var(--text-muted);
}
.scard :deep(.state) {
  display: flex;
  align-items: center;
  gap: 8px;
}
.scard :deep(.state__icon) {
  color: var(--win);
}
.scard :deep(.state__text) {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
}
.scard :deep(.cache-note) {
  margin: 0;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.scard :deep(.cache-note--ok) {
  color: var(--win);
}
.scard :deep(.cache-note--fail) {
  color: var(--loss);
}
</style>

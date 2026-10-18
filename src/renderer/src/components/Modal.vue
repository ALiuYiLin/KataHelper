<script setup lang="ts">
/**
 * 通用弹窗壳（Teleport + 遮罩 + 卡片 + 头/身/脚）。
 *
 * 之前快照卡的 6 个弹窗各自写了一遍遮罩、卡片、foot 对齐、`@click.self` 关闭；
 * 这里收敛成一套，业务弹窗只关心内容：
 *
 * ```vue
 * <Modal :open="open" title="导入快照" subtitle="…" @close="open = false">
 *   <template #body>…</template>
 *   <template #foot><Button variant="primary">导入</Button></template>
 * </Modal>
 * ```
 *
 * 高度策略：卡片最大 `calc(100vh - 80px)`，**body 区内部滚动**（`.scroll-thin`），
 * 头/脚固定 —— 内容多时不会把按钮挤出屏幕。
 */
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    open: boolean
    /** 卡片宽度（px） */
    width?: number
    title?: string
    subtitle?: string
    /** 点遮罩 / ESC 关闭 */
    closable?: boolean
  }>(),
  { width: 520, title: '', subtitle: '', closable: true }
)

const emit = defineEmits<{ close: [] }>()

const cardWidth = computed(() => `${props.width}px`)

function onOverlayClick(): void {
  if (props.closable) emit('close')
}
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="modal" @click.self="onOverlayClick">
      <div class="modal__card" :style="{ width: cardWidth }">
        <header v-if="title || $slots.head" class="modal__head">
          <slot name="head">
            <h3 class="modal__title">{{ title }}</h3>
            <p v-if="subtitle" class="modal__sub">{{ subtitle }}</p>
          </slot>
        </header>

        <div class="modal__body scroll-thin">
          <slot name="body" />
        </div>

        <footer v-if="$slots.foot" class="modal__foot">
          <slot name="foot" />
        </footer>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.modal {
  position: fixed;
  inset: 0;
  z-index: 200;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #00000073;
  backdrop-filter: blur(2px);
}
.modal__card {
  max-width: calc(100vw - 48px);
  max-height: calc(100vh - 80px);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border-radius: var(--r-xl);
  background: var(--bg-elevated);
  border: 1px solid var(--border-strong);
  box-shadow: 0 18px 48px #000000a6;
}
.modal__head {
  flex: none;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 18px 20px 0;
}
.modal__title {
  margin: 0;
  font-family: var(--font-cn);
  font-size: var(--fs-md);
  font-weight: 700;
  color: var(--text-primary);
}
.modal__sub {
  margin: 0;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.modal__body {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 14px 20px;
}
.modal__foot {
  flex: none;
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 0 20px 18px;
}
</style>

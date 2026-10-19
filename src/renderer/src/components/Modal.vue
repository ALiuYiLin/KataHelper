<script setup lang="ts">
/**
 * 通用弹窗壳 —— **对外契约不变**（`open` / `width` / `title` / `subtitle` / `closable` +
 * `head`/`body`/`foot` 三个插槽），内部从手写 Teleport 换成 reka-ui 的 Dialog
 * （设计稿规格写在 `components/shadcn/dialog/DialogContent.vue` 的注释里）。
 *
 * 业务弹窗写法不变：
 * ```vue
 * <Modal :open="open" title="导入快照" subtitle="…" @close="open = false">
 *   <template #body>…</template>
 *   <template #foot><Button variant="primary">导入</Button></template>
 * </Modal>
 * ```
 *
 * 高度策略不变：卡片最大 `calc(100vh - 80px)`，**body 区内部滚动**（`.scroll-thin`），
 * 头/脚固定 —— 内容多时不会把按钮挤出屏幕。
 */
import { computed } from 'vue'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle
} from '@renderer/components/shadcn/dialog'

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

const cardStyle = computed(() => ({ width: `${props.width}px` }))

/** reka 只在「用户主动关闭」（遮罩 / ESC）时把 open 置 false，这里翻译成旧契约的 close 事件 */
function onOpenChange(value: boolean): void {
  if (!value && props.closable) emit('close')
}

/**
 * 关掉「打开即自动聚焦第一个可聚焦元素」。
 *
 * reka 默认会 focus 到内容里的第一个 input，本应用的输入框有 `:focus` 高亮
 * （边框变 `--accent`），于是弹窗一开输入框就是蓝框 —— 旧的手写 Modal 没有这个行为，
 * 视觉门禁直接测出 0.65% 像素差。需要自动聚焦的弹窗自己调 `focus()` 即可。
 */
function onOpenAutoFocus(event: Event): void {
  event.preventDefault()
}
</script>

<template>
  <Dialog :open="open" @update:open="onOpenChange">
    <DialogContent :style="cardStyle" :show-close-button="false" @open-auto-focus="onOpenAutoFocus">
      <header
        v-if="title || $slots.head"
        class="modal__head flex flex-none flex-col gap-[6px] px-5 pt-[18px]">
        <slot name="head">
          <DialogTitle as="h3" class="modal__title font-cjk text-md font-bold text-foreground">
            {{ title }}
          </DialogTitle>
          <DialogDescription v-if="subtitle" class="modal__sub font-cjk text-xs text-subtle">
            {{ subtitle }}
          </DialogDescription>
        </slot>
      </header>

      <div class="modal__body scroll-thin flex min-h-0 flex-1 flex-col gap-[14px] px-5 py-[14px]">
        <slot name="body" />
      </div>

      <footer
        v-if="$slots.foot"
        class="modal__foot flex flex-none justify-end gap-2 px-5 pb-[18px]">
        <slot name="foot" />
      </footer>
    </DialogContent>
  </Dialog>
</template>

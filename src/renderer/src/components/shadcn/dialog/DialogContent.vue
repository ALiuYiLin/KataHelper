<script setup lang="ts">
/**
 * 弹窗卡片：设计稿规格（原来是 Modal.vue 的 `.modal__card`）。
 *
 * 关键：卡片是**遮罩的子节点、走正常流居中**，不是 `fixed + translate(-50%,-50%)`。
 * 被 transform 过的子树会独立栅格化，1px 边框与文字抗锯齿的落点会变；
 * 视觉门禁实测「弹窗内所有边框都差 1 像素」，所以这里刻意保留旧的层级结构。
 *
 * 与 shadcn 默认值的差别（逐条都是实测出来的）：
 * - 圆角 `rounded-[18px]`（`--r-xl`），默认 `rounded-lg` = 14px
 * - 底色 `bg-elevated`、描边 `border-border-strong`，默认是 `bg-background` + `border-border`
 * - 阴影 `0 18px 48px #000000a6`，默认 `shadow-lg`
 * - 宽度由调用方给（快照弹窗 520），`max-w-[calc(100vw-48px)]` + `max-h-[calc(100vh-80px)]`
 * - 内边距 0、`flex-col`：头/身/脚各自管 padding，body 内部滚动
 * - **不带右上角关闭按钮**（设计稿没有；关闭靠遮罩点击 / ESC）
 */
import type { DialogContentEmits, DialogContentProps } from 'reka-ui'
import type { HTMLAttributes } from 'vue'
import { reactiveOmit } from '@vueuse/core'
import { cn } from '@renderer/lib/utils'
import { DialogContent, DialogPortal, useForwardPropsEmits } from 'reka-ui'
import DialogOverlay from './DialogOverlay.vue'

defineOptions({
  inheritAttrs: false
})

const props = withDefaults(
  defineProps<
    DialogContentProps & { class?: HTMLAttributes['class']; showCloseButton?: boolean }
  >(),
  {
    showCloseButton: false
  }
)
const emits = defineEmits<DialogContentEmits>()

const delegatedProps = reactiveOmit(props, 'class')

const forwarded = useForwardPropsEmits(delegatedProps, emits)
</script>

<template>
  <DialogPortal>
    <DialogOverlay>
      <DialogContent
        data-slot="dialog-content"
        v-bind="{ ...$attrs, ...forwarded }"
        :class="
          cn(
            'data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 relative flex max-h-[calc(100vh-80px)] w-full max-w-[calc(100vw-48px)] flex-col overflow-hidden rounded-[18px] border border-border-strong bg-elevated shadow-[0_18px_48px_#000000a6] outline-none duration-200',
            props.class
          )
        ">
        <slot />
      </DialogContent>
    </DialogOverlay>
  </DialogPortal>
</template>

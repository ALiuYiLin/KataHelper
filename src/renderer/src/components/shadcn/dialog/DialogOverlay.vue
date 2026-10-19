<script setup lang="ts">
/**
 * 弹窗遮罩：设计稿 `#00000073` + `blur(2px)`，并且**兼任居中容器**（`flex items-center justify-center`）。
 *
 * 为什么不用 shadcn 默认那套「遮罩 + 用 `translate(-50%,-50%)` 定位的卡片」：
 * 被 transform/translate 过的子树会单独栅格化，1px 边框和文字抗锯齿的落点会变 ——
 * 视觉门禁实测「弹窗内所有边框都差 1 个像素」。旧实现是「遮罩 flex 居中 + 卡片正常流」，
 * 这里保持同样的结构（遮罩是父、卡片是子），像素才能逐点对上。
 *
 * 层级 `z-[200]` 与旧实现一致 —— 别改，悬浮小窗等组件的叠放依赖这个数值。
 */
import type { DialogOverlayProps } from 'reka-ui'
import type { HTMLAttributes } from 'vue'
import { reactiveOmit } from '@vueuse/core'
import { cn } from '@renderer/lib/utils'
import { DialogOverlay } from 'reka-ui'

const props = defineProps<DialogOverlayProps & { class?: HTMLAttributes['class'] }>()

const delegatedProps = reactiveOmit(props, 'class')
</script>

<template>
  <DialogOverlay
    data-slot="dialog-overlay"
    v-bind="delegatedProps"
    :class="
      cn(
        'data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 fixed inset-0 z-[200] flex items-center justify-center bg-[#00000073] backdrop-blur-[2px]',
        props.class
      )
    ">
    <slot />
  </DialogOverlay>
</template>

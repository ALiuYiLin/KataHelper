<script setup lang="ts">
/**
 * 开关（reka-ui `SwitchRoot`），尺寸/配色按设计稿，不是 shadcn 默认值。
 *
 * 设计稿实测：容器 38×21、圆角 11、未选 `--bg-hover` / 选中 `--accent`；
 * 滑块 17×17 纯白、左内边距 2px、选中最右 2px（`translateX(17px)`）。
 *
 * 改动默认值的理由（都是被视觉门禁抓出来的）：
 * - `border-0`：默认 `border` 是 1px `transparent`，会把滑块起点挤到 3px；
 * - `shadow-none`：默认 `shadow-xs`，设计稿没有；
 * - `p-[2px]` + `justify-start` + `size-[17px]`：默认是 flex 居中 + `size-4`（32×18.4 / 滑块 16），
 *   和设计稿差 6px / 2.6px；
 * - 去掉所有 `dark:`：主题由 token 决定。
 */
import type { SwitchRootEmits, SwitchRootProps } from 'reka-ui'
import type { HTMLAttributes } from 'vue'
import { reactiveOmit } from '@vueuse/core'
import { cn } from '@renderer/lib/utils'
import { SwitchRoot, SwitchThumb, useForwardPropsEmits } from 'reka-ui'

const props = defineProps<SwitchRootProps & { class?: HTMLAttributes['class'] }>()

const emits = defineEmits<SwitchRootEmits>()

const delegatedProps = reactiveOmit(props, 'class')

const forwarded = useForwardPropsEmits(delegatedProps, emits)
</script>

<template>
  <SwitchRoot
    v-slot="slotProps"
    data-slot="switch"
    v-bind="forwarded"
    :class="
      cn(
        'peer inline-flex h-[21px] w-[38px] shrink-0 items-center justify-start rounded-[11px] border-0 p-[2px] shadow-none outline-none transition-colors data-[state=checked]:bg-primary data-[state=unchecked]:bg-hover focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50',
        props.class
      )
    ">
    <SwitchThumb
      data-slot="switch-thumb"
      :class="
        cn(
          'pointer-events-none block size-[17px] rounded-full bg-white transition-transform data-[state=checked]:translate-x-[17px] data-[state=unchecked]:translate-x-0'
        )
      ">
      <slot name="thumb" v-bind="slotProps" />
    </SwitchThumb>
  </SwitchRoot>
</template>

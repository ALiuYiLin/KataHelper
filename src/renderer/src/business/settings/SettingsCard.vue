<script setup lang="ts">
/**
 * 设置页的卡片外壳（外观 / 常规 / 悬浮小窗 / 账号 / 权限 / 数据 / 关于 / 快照 共用）。
 *
 * 这里以前用 `:deep(.row)` / `:deep(.select)` 写共用样式：插槽内容由**父组件**渲染、
 * 带的是父组件的 scoped id，而 `[data-v-本组件] .row` 能命中 DOM 上的子节点，
 * 所以 `.row` / `.row__title` / `.select` / `.ghost-btn` 只管一份就到了所有卡片。
 *
 * 换成工具类后这条捷径不再成立（工具类按定义就没有作用域），于是每张卡片模板里
 * 自带这些工具类；BEM 类名（`row` / `row__title` / `select__native` …）仍然保留，
 * 它们是对差器与探针的钩子。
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
  <section
    class="scard flex flex-col rounded-xl border border-border bg-glass p-[18px]"
    :style="{ gap: `${gap}px` }">
    <header class="scard__head flex min-h-[18px] items-center gap-[10px]">
      <AppIcon v-if="icon" :name="icon" :size="19" class="scard__icon flex-none text-primary" />
      <div class="scard__titles min-w-0">
        <h2 class="scard__title font-cjk text-lg font-bold text-foreground">{{ title }}</h2>
        <p v-if="sub" class="scard__sub mt-[2px] font-cjk text-sm text-subtle">{{ sub }}</p>
      </div>
      <span class="scard__flex flex-1" />
      <slot name="actions" />
    </header>
    <slot />
  </section>
</template>

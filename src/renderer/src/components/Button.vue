<script setup lang="ts">
/**
 * 通用按钮 —— **外观契约不变**，实现换成 shadcn 的 `Button` + 工具类。
 *
 * 之前四个页面各写一套 `.ghost-btn` / `.snap-primary` / `.snap-ghost` / `.snap-apply`，
 * 收敛成这一套后，现在再换一层实现（`components/shadcn/button`），
 * 调用点一行都不用改：`<Button variant="primary" size="lg">` 还是那个意思。
 *
 * | variant | 外观 | 用途 |
 * | --- | --- | --- |
 * | `primary` | `--accent` 实底 + 白字，hover `--accent-strong` | 主操作（保存 / 应用 / 导入） |
 * | `ghost` | `--bg-elevated` + 描边 + 次要文字 | 次要操作（详情 / 导出 / 取消） |
 * | `danger` | 同 ghost，文字 `--loss` | 删除 |
 *
 * 尺寸沿用设计稿：`sm` 26（行内）· `md` 30（弹窗/卡片内）· `lg` 36（标题栏主按钮，圆角 11）。
 * 这些**都是实测值**（`getBoundingClientRect`），别改成 Tailwind 的 24/28/32。
 */
import { computed } from 'vue'
import { Button as ShadcnButton } from '@renderer/components/shadcn/button'
import { cn } from '@renderer/lib/utils'

const props = withDefaults(
  defineProps<{
    variant?: 'primary' | 'ghost' | 'danger'
    size?: 'sm' | 'md' | 'lg'
    disabled?: boolean
    /** 撑满父容器宽度 */
    block?: boolean
    type?: 'button' | 'submit'
  }>(),
  { variant: 'ghost', size: 'md', disabled: false, block: false, type: 'button' }
)

defineEmits<{ click: [event: MouseEvent] }>()

/*
 * 这几段是在「抵消 shadcn Button 的默认值」，每一行都对应一个真实测出来的偏差：
 * - `py-0`：默认 `py-2`（8px），设计稿是 `padding: 0 10px`，高度全靠 h-[30px]
 * - `leading-[1.4]`：默认 text-xs 的行高是 1.333（17.33px），设计稿继承 body 的 1.4（18.2px）
 * - `[&_svg:not([class*='size-'])]:size-auto`：默认强制 svg 16px，会盖掉 AppIcon 的 :size 属性（13px）
 * - `has-[>svg]:px-[9px]`：默认对「含 svg 的按钮」有 `has-[>svg]:px-3` 变体，
 *   它的选择器比普通 `px-[9px]` 更具体，不改写会赢（实测 padding 变 8px 12px）
 */
const BASE =
  "flex-none inline-flex items-center justify-center gap-[6px] py-0 rounded-[6px] font-cjk text-xs font-semibold whitespace-nowrap transition-colors [&_svg:not([class*='size-'])]:size-auto disabled:opacity-45 disabled:cursor-not-allowed"

const SIZES: Record<string, string> = {
  sm: 'h-[26px] min-w-[44px] px-[9px] has-[>svg]:px-[9px]',
  md: 'h-[30px] min-w-[49px] px-[10px] has-[>svg]:px-[10px]',
  lg: 'h-9 rounded-[11px] px-[10px] has-[>svg]:px-[10px]'
}

const VARIANTS: Record<string, string> = {
  primary: 'bg-primary text-white hover:bg-accent-strong hover:text-[#0a0d13]',
  ghost:
    'border border-border bg-elevated text-muted-foreground hover:border-border-strong hover:text-foreground',
  danger: 'border border-border bg-elevated text-loss hover:border-loss'
}

const classes = computed(() =>
  cn(BASE, SIZES[props.size], VARIANTS[props.variant], props.block && 'w-full')
)
</script>

<template>
  <ShadcnButton
    as="button"
    :type="type"
    :class="classes"
    :disabled="disabled"
    @click="$emit('click', $event)">
    <slot />
  </ShadcnButton>
</template>

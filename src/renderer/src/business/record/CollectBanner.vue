<script setup lang="ts">
/**
 * 采集模式横幅（设计稿 zRdg0 的 CollectBanner）：进度 / 分页 / 继续·中止·回到常规页。
 *
 * 只有「采集模式」才出现，视觉门禁的门禁用例平时看不到它，所以这段是逐条对照原 CSS 写的：
 * 边框色是 `color-mix(in srgb, var(--blade) 35%, var(--border))`（工具类里没有这个混色，
 * 用 `[border-color:...]` 任意属性表达）；忙碌圆点的呼吸动画 `collect-pulse` 的 keyframes
 * 原先在 `views/record/record.css`，现在统一放在 `styles/base.css`（组件里已经没有 CSS 文件了）。
 */
export interface CollectVm {
  collecting: boolean
  pages: number
  scanned: number
  hits: number
  error?: string
  page: number
  pageCount: number
}

defineProps<{ vm: CollectVm }>()
const emit = defineEmits<{
  prev: []
  next: []
  continue: []
  stop: []
  back: []
}>()
</script>

<template>
  <div
    class="collect flex items-center gap-2 rounded-md border bg-accent-soft px-3 py-2 [border-color:color-mix(in_srgb,var(--blade)_35%,var(--border))]">
    <div class="collect__left flex flex-none items-center gap-[7px]">
      <span
        class="collect__dot size-[7px] rounded-full bg-subtle"
        :class="
          vm.collecting
            ? 'collect__dot--busy animate-[collect-pulse_1.2s_ease-in-out_infinite] bg-[var(--blade)]'
            : ''
        " />
      <span class="collect__title whitespace-nowrap font-cjk text-xs font-semibold text-foreground">
        采集模式 · 已收集 {{ vm.pages }} 页
        <template v-if="vm.collecting">（进行中…）</template>
      </span>
    </div>
    <span
      class="collect__sub overflow-hidden text-ellipsis whitespace-nowrap font-cjk text-xs text-muted-foreground">
      已扫描 {{ vm.scanned }} 场 · 命中 {{ vm.hits }} 场
      <template v-if="vm.error">· {{ vm.error }}</template>
    </span>
    <span class="collect__spacer min-w-2 flex-1" />
    <span v-if="vm.pageCount > 1" class="collect__pager inline-flex items-center gap-1">
      <button
        class="collect__btn h-[26px] flex-none cursor-pointer rounded-sm border border-border bg-panel px-[10px] font-cjk text-xs text-muted-foreground enabled:hover:border-border-strong enabled:hover:text-foreground disabled:cursor-default disabled:opacity-50"
        type="button"
        :disabled="vm.page <= 1"
        @click="emit('prev')">
        ‹
      </button>
      <span class="collect__page min-w-[46px] text-center font-sans text-xs text-muted-foreground">
        {{ vm.page }} / {{ vm.pageCount }}
      </span>
      <button
        class="collect__btn h-[26px] flex-none cursor-pointer rounded-sm border border-border bg-panel px-[10px] font-cjk text-xs text-muted-foreground enabled:hover:border-border-strong enabled:hover:text-foreground disabled:cursor-default disabled:opacity-50"
        type="button"
        :disabled="vm.page >= vm.pageCount"
        @click="emit('next')">
        ›
      </button>
    </span>
    <button
      class="collect__btn h-[26px] flex-none cursor-pointer rounded-sm border border-border bg-panel px-[10px] font-cjk text-xs text-muted-foreground enabled:hover:border-border-strong enabled:hover:text-foreground disabled:cursor-default disabled:opacity-50"
      type="button"
      :disabled="vm.collecting"
      @click="emit('continue')">
      继续采集
    </button>
    <button
      class="collect__btn h-[26px] flex-none cursor-pointer rounded-sm border border-border bg-panel px-[10px] font-cjk text-xs text-muted-foreground enabled:hover:border-border-strong enabled:hover:text-foreground disabled:cursor-default disabled:opacity-50"
      type="button"
      :disabled="!vm.collecting"
      @click="emit('stop')">
      中止采集
    </button>
    <button
      class="collect__btn collect__btn--primary h-[26px] flex-none cursor-pointer rounded-sm border border-transparent bg-[var(--blade)] px-[10px] font-cjk text-xs font-semibold text-white enabled:hover:brightness-[1.08] disabled:cursor-default disabled:opacity-50"
      type="button"
      @click="emit('back')">
      重新加载常规页
    </button>
  </div>
</template>

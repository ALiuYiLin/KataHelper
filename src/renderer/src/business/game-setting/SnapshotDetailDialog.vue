<script setup lang="ts">
/**
 * 快照详情弹窗（设计稿 `fAd8B` Panel 3）。
 *
 * 只负责外壳：CardHead（chip + 说明）→ Top（名称 / 元信息 + 应用·导出·删除）→
 * 对比表交给 `SnapshotDiffTable`。
 *
 * 这套弹窗**长得和通用 `Modal` 不一样**（760 宽、`bg-panel`、顶部一条 `bg-elevated` 的
 * 标题栏 + chip），所以没有套 `Modal`；但它原来自己写了一套 `Teleport + .mask`，
 * 现在改成复用共享的 `Dialog` / `DialogContent` 原语（遮罩、居中方式、ESC/遮罩关闭、
 * 焦点陷阱都跟其它弹窗一致），差异只在卡片配色和尺寸上，用工具类覆盖。
 */
import AppIcon from '@renderer/components/AppIcon.vue'
import Button from '@renderer/components/Button.vue'
import { Dialog, DialogContent } from '@renderer/components/shadcn/dialog'
import SnapshotDiffTable from './SnapshotDiffTable.vue'
import type { DiffSample, SnapshotMeta } from './types'

defineProps<{
  open: boolean
  meta: SnapshotMeta | null
  detail: { count: number; samples: DiffSample[] } | null
  accountLabel: string
  metaText: string
}>()

defineEmits<{ apply: []; export: []; remove: []; close: [] }>()
</script>

<template>
  <Dialog :open="open" @update:open="(value: boolean) => !value && $emit('close')">
    <DialogContent
      class="w-[760px] border-border bg-panel shadow-[0_20px_52px_#000000b3]"
      @open-auto-focus="(event: Event) => event.preventDefault()">
      <header
        class="dialog__head flex flex-none items-center gap-[11px] border-b border-border bg-elevated px-[18px] py-3">
        <span
          class="dialog__chip rounded-[7px] bg-accent-soft px-[10px] py-[3px] font-cjk text-xs font-semibold text-accent-strong">
          快照详情
        </span>
        <span class="dialog__flex flex-1" />
        <span class="dialog__desc font-cjk text-xs text-subtle">
          当前与快照按分组对比，只高亮有差异的项
        </span>
      </header>

      <div class="dialog__body scroll-thin flex min-h-0 flex-1 flex-col p-[18px]">
        <div class="dialog__top flex items-center gap-[9px] border-b border-border pb-[9px]">
          <div class="dialog__titles flex min-w-0 flex-col gap-[2px]">
            <span class="dialog__name font-cjk text-sm font-bold text-foreground">
              {{ meta?.label }}
            </span>
            <span
              class="dialog__meta overflow-hidden text-ellipsis whitespace-nowrap font-cjk text-xs text-subtle">
              {{ metaText }}
            </span>
          </div>
          <span class="dialog__flex flex-1" />
          <Button variant="primary" size="md" @click="$emit('apply')">应用</Button>
          <Button size="md" @click="$emit('export')">
            <AppIcon name="download" :size="11" />
            <span>导出</span>
          </Button>
          <Button size="md" @click="$emit('remove')">删除</Button>
        </div>

        <p v-if="!detail" class="dialog__empty mt-3 font-cjk text-xs text-subtle">
          正在比对当前设置…
        </p>
        <SnapshotDiffTable
          v-else
          :samples="detail.samples"
          :count="detail.count"
          :account-label="accountLabel" />
      </div>
    </DialogContent>
  </Dialog>
</template>

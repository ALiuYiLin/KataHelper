<script setup lang="ts">
/**
 * 游戏设置快照 —— 单行（设计稿 `fAd8B` / `YTpuS` 的 Snap 行）。
 *
 * 第一行：名称（fs-sm semibold）+ 「自动」标记 + 来源账号 + 时间 + 大小
 * 第二行右对齐：[应用][详情/收起][删除]
 * 第三行：详情面板（由父组件通过 `#detail` 插槽塞进来）
 *
 * 样式全部工具类化（原来 50 行 scoped CSS）：行 gap 7、上下 padding 11、下边线 1，
 * 四列栅格 `minmax(0,1fr) 190 130 80`、列间距 18 —— 都是设计稿实测值。
 */
import Button from '@renderer/components/Button.vue'
import type { SnapshotMeta } from './types'

defineProps<{
  item: SnapshotMeta
  applying: boolean
  disabled: boolean
  detailOpen: boolean
  timeText: string
  sizeText: string
}>()

defineEmits<{
  apply: []
  detail: []
  remove: []
}>()
</script>

<template>
  <li class="srow flex flex-col gap-[7px] py-[11px] border-b border-border">
    <div class="srow__main grid grid-cols-[minmax(0,1fr)_190px_130px_80px] items-center gap-[18px]">
      <span
        class="col col--name flex items-center gap-[6px] font-cjk text-xs text-muted-foreground">
        <span
          class="srow__name overflow-hidden text-ellipsis whitespace-nowrap text-sm font-semibold text-foreground">
          {{ item.label }}
        </span>
        <span
          v-if="item.kind === 'restore-point'"
          class="srow__auto flex-none rounded-[5px] bg-accent-soft px-[6px] py-[1px] font-cjk text-xs font-semibold text-accent-strong">
          自动
        </span>
      </span>
      <span class="col col--account font-cjk text-xs text-muted-foreground">
        {{ item.sourceAccount?.gameName ?? '未知账号' }}
        <template v-if="item.sourceAccount?.tagLine">#{{ item.sourceAccount.tagLine }}</template>
      </span>
      <span class="col col--time font-cjk text-xs text-muted-foreground">{{ timeText }}</span>
      <span class="col col--size font-cjk text-xs text-muted-foreground">{{ sizeText }}</span>
    </div>

    <div class="srow__actions flex justify-end gap-1">
      <Button
        variant="primary"
        size="sm"
        :disabled="disabled || applying"
        :title="disabled ? '客户端未连接或对局进行中' : '应用这份快照'"
        @click="$emit('apply')">
        {{ applying ? '应用中…' : '应用' }}
      </Button>
      <Button size="sm" @click="$emit('detail')">{{ detailOpen ? '收起' : '详情' }}</Button>
      <Button variant="danger" size="sm" @click="$emit('remove')">删除</Button>
    </div>

    <slot name="detail" />
  </li>
</template>

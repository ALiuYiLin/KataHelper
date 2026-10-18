<script setup lang="ts">
/**
 * 游戏设置快照 —— 单行（设计稿 `fAd8B` / `YTpuS` 的 Snap 行）。
 *
 * 第一行：名称（fs-sm semibold）+ 「自动」标记 + 来源账号 + 时间 + 大小
 * 第二行右对齐：[应用][详情/收起][删除]
 * 第三行：详情面板（由父组件通过 `#detail` 插槽塞进来）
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
  <li class="srow">
    <div class="srow__main">
      <span class="col col--name">
        <span class="srow__name">{{ item.label }}</span>
        <span v-if="item.kind === 'restore-point'" class="srow__auto">自动</span>
      </span>
      <span class="col col--account">
        {{ item.sourceAccount?.gameName ?? '未知账号' }}
        <template v-if="item.sourceAccount?.tagLine">#{{ item.sourceAccount.tagLine }}</template>
      </span>
      <span class="col col--time">{{ timeText }}</span>
      <span class="col col--size">{{ sizeText }}</span>
    </div>

    <div class="srow__actions">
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

<style scoped>
/* 设计稿：行 gap $space-2(6.7)、上下 padding $space-4(11)、下边线 1.1 */
.srow {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 11px 0;
  border-bottom: 1px solid var(--border);
}
.srow__main {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 190px 130px 80px;
  gap: 18px;
  align-items: center;
}
.col {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.col--name {
  display: flex;
  align-items: center;
  gap: 6px;
}
.srow__name {
  font-size: var(--fs-sm);
  font-weight: 600;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.srow__auto {
  flex: none;
  padding: 1px 6px;
  border-radius: 5px;
  background: var(--accent-soft);
  color: var(--accent-strong);
  font-size: var(--fs-xs);
  font-weight: 600;
}
.srow__actions {
  display: flex;
  justify-content: flex-end;
  gap: 4px;
}
</style>

<script setup lang="ts">
/**
 * 快照详情弹窗（设计稿 `fAd8B` Panel 3）。
 *
 * 只负责外壳：CardHead（chip + 说明）→ Top（名称 / 元信息 + 应用·导出·删除）→
 * 对比表交给 `SnapshotDiffTable`。
 */
import AppIcon from '@renderer/components/AppIcon.vue'
import Button from '@renderer/components/Button.vue'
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
  <Teleport to="body">
    <div v-if="open" class="mask" @click.self="$emit('close')">
      <div class="dialog">
        <header class="dialog__head">
          <span class="dialog__chip">快照详情</span>
          <span class="dialog__flex" />
          <span class="dialog__desc">当前与快照按分组对比，只高亮有差异的项</span>
        </header>

        <div class="dialog__body scroll-thin">
          <div class="dialog__top">
            <div class="dialog__titles">
              <span class="dialog__name">{{ meta?.label }}</span>
              <span class="dialog__meta">{{ metaText }}</span>
            </div>
            <span class="dialog__flex" />
            <Button variant="primary" size="md" @click="$emit('apply')">应用</Button>
            <Button size="md" @click="$emit('export')">
              <AppIcon name="download" :size="11" />
              <span>导出</span>
            </Button>
            <Button size="md" @click="$emit('remove')">删除</Button>
          </div>

          <p v-if="!detail" class="dialog__empty">正在比对当前设置…</p>
          <SnapshotDiffTable
            v-else
            :samples="detail.samples"
            :count="detail.count"
            :account-label="accountLabel" />
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.mask {
  position: fixed;
  inset: 0;
  z-index: 200;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #00000073;
  backdrop-filter: blur(2px);
}
.dialog {
  display: flex;
  flex-direction: column;
  width: 760px;
  max-width: calc(100vw - 48px);
  max-height: calc(100vh - 80px);
  overflow: hidden;
  background: var(--bg-panel);
  border: 1px solid var(--border);
  border-radius: 18px;
  box-shadow: 0 20px 52px #000000b3;
}
.dialog__head {
  flex: none;
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 12px 18px;
  background: var(--bg-elevated);
  border-bottom: 1px solid var(--border);
}
.dialog__chip {
  padding: 3px 10px;
  border-radius: 7px;
  background: var(--accent-soft);
  color: var(--accent-strong);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
}
.dialog__flex {
  flex: 1;
}
.dialog__desc {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.dialog__body {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  padding: 18px;
}
.dialog__top {
  display: flex;
  align-items: center;
  gap: 9px;
  padding-bottom: 9px;
  border-bottom: 1px solid var(--border);
}
.dialog__titles {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.dialog__name {
  font-family: var(--font-cn);
  font-size: var(--fs-sm);
  font-weight: 700;
  color: var(--text-primary);
}
.dialog__meta {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dialog__empty {
  margin: 12px 0 0;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
</style>

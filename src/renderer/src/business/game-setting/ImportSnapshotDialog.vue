<script setup lang="ts">
/**
 * 导入快照弹窗（设计稿 `fAd8B` Panel 5）。
 *
 * 拖拽/选择文件 → 文件预览（名称 / 来源账号 / 项数 / 大小 / 版本）→ 保存为 → [取消][导入]。
 * **导入只入库、不自动应用**（确认无误后再手动点「应用」）。
 */
import AppIcon from '@renderer/components/AppIcon.vue'
import Button from '@renderer/components/Button.vue'
import Modal from '@renderer/components/Modal.vue'
import type { ImportPreview } from './types'

defineProps<{
  open: boolean
  filePath: string
  preview: ImportPreview | null
  importing: boolean
}>()

const name = defineModel<string>('name', { required: true })

defineEmits<{ pick: []; import: []; close: [] }>()
</script>

<template>
  <Modal
    :open="open"
    :width="520"
    title="导入快照"
    subtitle="导入只入库、不自动应用；确认无误后再手动点「应用」"
    @close="$emit('close')">
    <template #body>
      <button class="drop" type="button" @click="$emit('pick')">
        <AppIcon name="upload" :size="20" />
        <span class="drop__title">拖拽 .kata-snapshot 到这里，或点击选择文件</span>
        <span class="drop__sub">{{ filePath || '支持 .kata-snapshot / .json' }}</span>
      </button>

      <p v-if="importing" class="muted">正在解析…</p>
      <p v-else-if="preview && !preview.ok" class="muted muted--warn">
        <AppIcon name="triangle-alert" :size="13" />
        <span>{{ preview.error }}</span>
      </p>
      <div v-else-if="preview?.meta" class="preview">
        <div class="preview__row">
          <span class="preview__label">名称</span>
          <span class="preview__value">{{ preview.meta.label }}</span>
        </div>
        <div class="preview__row">
          <span class="preview__label">来源账号</span>
          <span class="preview__value">{{ preview.meta.account ?? '未知' }}</span>
        </div>
        <div class="preview__row">
          <span class="preview__label">项数</span>
          <span class="preview__value">
            游戏设置 {{ preview.meta.settings }} 项 · 按键 {{ preview.meta.keybinds }} 项
          </span>
        </div>
        <div class="preview__row">
          <span class="preview__label">大小</span>
          <span class="preview__value">
            {{ Math.max(1, Math.round(preview.meta.bytes / 1024)) }} KB
          </span>
        </div>
        <div class="preview__row">
          <span class="preview__label">版本</span>
          <span class="preview__value">
            {{ preview.meta.clientVersion ?? '未写入' }}
            <span v-if="preview.incompatible" class="preview__warn">（与当前不一致）</span>
          </span>
        </div>
        <label class="field">
          <span class="field__label">保存为</span>
          <input v-model="name" class="field__input" type="text" />
        </label>
      </div>
    </template>

    <template #foot>
      <Button @click="$emit('close')">取消</Button>
      <Button variant="primary" :disabled="!preview?.token || importing" @click="$emit('import')">
        导入
      </Button>
    </template>
  </Modal>
</template>

<style scoped>
.drop {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 22px 16px;
  border-radius: var(--r-md);
  border: 1px dashed var(--border-strong);
  background: var(--bg-panel);
  color: var(--text-muted);
  cursor: pointer;
}
.drop:hover {
  border-color: var(--accent);
  color: var(--text-secondary);
}
.drop__title {
  font-family: var(--font-cn);
  font-size: var(--fs-sm);
  color: var(--text-primary);
}
.drop__sub {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
}
.muted {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  color: var(--text-muted);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
}
.muted--warn {
  color: var(--loss);
}
.preview {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.preview__row {
  display: grid;
  grid-template-columns: 88px minmax(0, 1fr);
  gap: 10px;
  align-items: center;
}
.preview__label {
  color: var(--text-muted);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
}
.preview__value {
  color: var(--text-primary);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.preview__warn {
  color: var(--loss);
}
.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.field__label {
  color: var(--text-muted);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
}
.field__input {
  height: 34px;
  padding: 0 10px;
  border-radius: var(--r-sm);
  border: 1px solid var(--border);
  background: var(--bg-panel);
  color: var(--text-primary);
  font-family: var(--font-cn);
  font-size: var(--fs-sm);
  outline: none;
}
.field__input:focus {
  border-color: var(--accent);
}
</style>

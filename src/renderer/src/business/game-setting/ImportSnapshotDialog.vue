<script setup lang="ts">
/**
 * 导入快照弹窗（设计稿 `fAd8B` Panel 5）。
 *
 * 拖拽/选择文件 → 文件预览（名称 / 来源账号 / 项数 / 大小 / 版本）→ 保存为 → [取消][导入]。
 * **导入只入库、不自动应用**（确认无误后再手动点「应用」）。
 *
 * 样式全部工具类化（原来 89 行 scoped CSS）；「保存为」输入框换成 shadcn `Input`，
 * 尺寸/边框/圆角/字号按设计稿覆盖（34 高 / 8 圆角 / `--border` / 14px / 左内距 10 / 无阴影）。
 */
import AppIcon from '@renderer/components/AppIcon.vue'
import Button from '@renderer/components/Button.vue'
import Modal from '@renderer/components/Modal.vue'
import { Input } from '@renderer/components/shadcn/input'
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
      <button
        class="drop flex cursor-pointer flex-col items-center gap-[6px] rounded-md border border-dashed border-border-strong bg-panel px-4 py-[22px] text-subtle hover:border-ring hover:text-muted-foreground"
        type="button"
        @click="$emit('pick')">
        <AppIcon name="upload" :size="20" />
        <span class="drop__title font-cjk text-sm text-foreground">
          拖拽 .kata-snapshot 到这里，或点击选择文件
        </span>
        <span class="drop__sub text-xs">{{ filePath || '支持 .kata-snapshot / .json' }}</span>
      </button>

      <p v-if="importing" class="muted flex items-center gap-[6px] font-cjk text-xs text-subtle">
        正在解析…
      </p>
      <p
        v-else-if="preview && !preview.ok"
        class="muted muted--warn flex items-center gap-[6px] font-cjk text-xs text-loss">
        <AppIcon name="triangle-alert" :size="13" />
        <span>{{ preview.error }}</span>
      </p>
      <div v-else-if="preview?.meta" class="preview flex flex-col gap-[6px]">
        <div class="preview__row grid grid-cols-[88px_minmax(0,1fr)] items-center gap-[10px]">
          <span class="preview__label font-cjk text-xs text-subtle">名称</span>
          <span
            class="preview__value min-w-0 overflow-hidden text-ellipsis whitespace-nowrap font-cjk text-xs text-foreground">
            {{ preview.meta.label }}
          </span>
        </div>
        <div class="preview__row grid grid-cols-[88px_minmax(0,1fr)] items-center gap-[10px]">
          <span class="preview__label font-cjk text-xs text-subtle">来源账号</span>
          <span
            class="preview__value min-w-0 overflow-hidden text-ellipsis whitespace-nowrap font-cjk text-xs text-foreground">
            {{ preview.meta.account ?? '未知' }}
          </span>
        </div>
        <div class="preview__row grid grid-cols-[88px_minmax(0,1fr)] items-center gap-[10px]">
          <span class="preview__label font-cjk text-xs text-subtle">项数</span>
          <span
            class="preview__value min-w-0 overflow-hidden text-ellipsis whitespace-nowrap font-cjk text-xs text-foreground">
            游戏设置 {{ preview.meta.settings }} 项 · 按键 {{ preview.meta.keybinds }} 项
          </span>
        </div>
        <div class="preview__row grid grid-cols-[88px_minmax(0,1fr)] items-center gap-[10px]">
          <span class="preview__label font-cjk text-xs text-subtle">大小</span>
          <span
            class="preview__value min-w-0 overflow-hidden text-ellipsis whitespace-nowrap font-cjk text-xs text-foreground">
            {{ Math.max(1, Math.round(preview.meta.bytes / 1024)) }} KB
          </span>
        </div>
        <div class="preview__row grid grid-cols-[88px_minmax(0,1fr)] items-center gap-[10px]">
          <span class="preview__label font-cjk text-xs text-subtle">版本</span>
          <span
            class="preview__value min-w-0 overflow-hidden text-ellipsis whitespace-nowrap font-cjk text-xs text-foreground">
            {{ preview.meta.clientVersion ?? '未写入' }}
            <span v-if="preview.incompatible" class="preview__warn text-loss">
              （与当前不一致）
            </span>
          </span>
        </div>
        <label class="field flex flex-col gap-[6px]">
          <span class="field__label font-cjk text-xs text-subtle">保存为</span>
          <Input
            v-model="name"
            class="field__input h-[34px] rounded-sm border-border bg-panel px-[10px] py-0 font-cjk text-sm text-foreground shadow-none"
            type="text" />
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

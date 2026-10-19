<script setup lang="ts">
/**
 * 保存命名弹窗（设计稿 `fAd8B` Panel 1）。
 *
 * 名称输入 + 四组「包含范围」勾选（**按键映射默认勾选、排第一**：
 * 同一台电脑换号，键位 / 快捷施法 / 鼠标灵敏度必须与主播一致）。
 *
 * 样式全部工具类化（原来 68 行 scoped CSS）；名称输入换成 `components/shadcn/input`，
 * 尺寸/边框/圆角/文字按设计稿覆盖 shadcn 默认值（34 高、8 圆角、`--border`、14px、左内距 10）。
 * 四组勾选仍是原生 `<input type="checkbox">`：设计稿没有勾选框规格，
 * 换成 shadcn Checkbox（16×16 + accent 底）会改变观感，等设计侧给规格再动。
 */
import Button from '@renderer/components/Button.vue'
import Modal from '@renderer/components/Modal.vue'
import { Input } from '@renderer/components/shadcn/input'
import type { SnapshotScope } from './types'

defineProps<{
  open: boolean
  accountLabel: string
  saving: boolean
}>()

const name = defineModel<string>('name', { required: true })
const scope = defineModel<SnapshotScope>('scope', { required: true })

defineEmits<{ save: []; close: [] }>()
</script>

<template>
  <Modal
    :open="open"
    :width="520"
    title="保存快照：命名 + 选择包含范围"
    :subtitle="`来源 ${accountLabel}`"
    @close="$emit('close')">
    <template #body>
      <label class="field flex flex-col gap-[6px]">
        <span class="field__label font-cjk text-xs text-subtle">名称</span>
        <Input
          v-model="name"
          class="field__input h-[34px] rounded-sm border-border bg-panel px-[10px] py-0 font-cjk text-sm text-foreground shadow-none"
          type="text"
          placeholder="直播用 · 高画质" />
      </label>

      <div class="scope flex flex-col gap-2">
        <label
          class="scope__row flex items-start gap-[10px] rounded-sm bg-panel px-[10px] py-2 cursor-pointer">
          <input v-model="scope.keybinds" type="checkbox" />
          <span class="scope__body flex flex-col gap-[2px]">
            <span class="scope__name font-cjk text-sm font-semibold text-foreground">按键映射</span>
            <span class="scope__desc font-cjk text-xs text-subtle">
              键位 / 快捷施法 / 鼠标灵敏度 —— 同一台电脑换号，键位保持一致
            </span>
          </span>
        </label>
        <label
          class="scope__row flex items-start gap-[10px] rounded-sm bg-panel px-[10px] py-2 cursor-pointer">
          <input v-model="scope.video" type="checkbox" />
          <span class="scope__body flex flex-col gap-[2px]">
            <span class="scope__name font-cjk text-sm font-semibold text-foreground">
              视频与画面
            </span>
            <span class="scope__desc font-cjk text-xs text-subtle">分辨率 / 画质 / 帧率上限</span>
          </span>
        </label>
        <label
          class="scope__row flex items-start gap-[10px] rounded-sm bg-panel px-[10px] py-2 cursor-pointer">
          <input v-model="scope.hud" type="checkbox" />
          <span class="scope__body flex flex-col gap-[2px]">
            <span class="scope__name font-cjk text-sm font-semibold text-foreground">
              HUD 与音频
            </span>
            <span class="scope__desc font-cjk text-xs text-subtle">界面缩放 / 飘字 / 主音量</span>
          </span>
        </label>
        <label
          class="scope__row flex items-start gap-[10px] rounded-sm bg-panel px-[10px] py-2 cursor-pointer">
          <input v-model="scope.chat" type="checkbox" />
          <span class="scope__body flex flex-col gap-[2px]">
            <span class="scope__name font-cjk text-sm font-semibold text-foreground">
              聊天与社交
            </span>
            <span class="scope__desc font-cjk text-xs text-subtle">屏蔽表情 / 队伍频道</span>
          </span>
        </label>
      </div>
    </template>

    <template #foot>
      <Button @click="$emit('close')">取消</Button>
      <Button variant="primary" :disabled="saving" @click="$emit('save')">
        {{ saving ? '保存中…' : '保存快照' }}
      </Button>
    </template>
  </Modal>
</template>

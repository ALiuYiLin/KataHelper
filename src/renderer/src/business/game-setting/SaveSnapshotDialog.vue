<script setup lang="ts">
/**
 * 保存命名弹窗（设计稿 `fAd8B` Panel 1）。
 *
 * 名称输入 + 四组「包含范围」勾选（**按键映射默认勾选、排第一**：
 * 同一台电脑换号，键位 / 快捷施法 / 鼠标灵敏度必须与主播一致）。
 */
import Button from '@renderer/components/Button.vue'
import Modal from '@renderer/components/Modal.vue'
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
  <Modal :open="open" :width="520" title="保存快照：命名 + 选择包含范围" @close="$emit('close')">
    <template #head>
      <h3 class="title">保存快照：命名 + 选择包含范围</h3>
      <p class="sub">来源 {{ accountLabel }}</p>
    </template>

    <template #body>
      <label class="field">
        <span class="field__label">名称</span>
        <input v-model="name" class="field__input" type="text" placeholder="直播用 · 高画质" />
      </label>

      <div class="scope">
        <label class="scope__row">
          <input v-model="scope.keybinds" type="checkbox" />
          <span class="scope__body">
            <span class="scope__name">按键映射</span>
            <span class="scope__desc">
              键位 / 快捷施法 / 鼠标灵敏度 —— 同一台电脑换号，键位保持一致
            </span>
          </span>
        </label>
        <label class="scope__row">
          <input v-model="scope.video" type="checkbox" />
          <span class="scope__body">
            <span class="scope__name">视频与画面</span>
            <span class="scope__desc">分辨率 / 画质 / 帧率上限</span>
          </span>
        </label>
        <label class="scope__row">
          <input v-model="scope.hud" type="checkbox" />
          <span class="scope__body">
            <span class="scope__name">HUD 与音频</span>
            <span class="scope__desc">界面缩放 / 飘字 / 主音量</span>
          </span>
        </label>
        <label class="scope__row">
          <input v-model="scope.chat" type="checkbox" />
          <span class="scope__body">
            <span class="scope__name">聊天与社交</span>
            <span class="scope__desc">屏蔽表情 / 队伍频道</span>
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

<style scoped>
.title {
  margin: 0;
  font-family: var(--font-cn);
  font-size: var(--fs-md);
  font-weight: 700;
  color: var(--text-primary);
}
.sub {
  margin: 0;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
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
.scope {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.scope__row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 8px 10px;
  border-radius: var(--r-sm);
  background: var(--bg-panel);
  cursor: pointer;
}
.scope__body {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.scope__name {
  font-family: var(--font-cn);
  font-size: var(--fs-sm);
  font-weight: 600;
  color: var(--text-primary);
}
.scope__desc {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
</style>

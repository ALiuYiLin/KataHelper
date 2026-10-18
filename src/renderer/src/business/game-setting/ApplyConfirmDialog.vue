<script setup lang="ts">
/**
 * 应用确认弹窗（设计稿 `fAd8B` Panel 2）。
 *
 * 警示条「将覆盖 XXX 当前的游戏内设置」+ 三项摘要（视频 / 按键映射 / HUD 音频）+
 * 「应用后立即生效，无需重启；应用前会自动生成还原点」+ [取消][应用]。
 */
import AppIcon from '@renderer/components/AppIcon.vue'
import Button from '@renderer/components/Button.vue'
import Modal from '@renderer/components/Modal.vue'

defineProps<{
  open: boolean
  accountLabel: string
  summary: { video: string; keybinds: string; hudAudio: string } | null
  applying: boolean
}>()

defineEmits<{ apply: []; close: [] }>()
</script>

<template>
  <Modal :open="open" :width="520" title="应用快照" @close="$emit('close')">
    <template #head>
      <h3 class="title">应用快照</h3>
      <p class="warn">
        <AppIcon name="triangle-alert" :size="13" />
        <span>将覆盖 {{ accountLabel }} 当前的游戏内设置</span>
      </p>
    </template>

    <template #body>
      <ul class="summary">
        <li>
          <span class="summary__label">视频</span>
          <span class="summary__value">{{ summary?.video ?? '读取中…' }}</span>
        </li>
        <li>
          <span class="summary__label">按键映射</span>
          <span class="summary__value">{{ summary?.keybinds ?? '读取中…' }}</span>
        </li>
        <li>
          <span class="summary__label">HUD / 音频</span>
          <span class="summary__value">{{ summary?.hudAudio ?? '读取中…' }}</span>
        </li>
      </ul>

      <p class="note">
        应用后立即生效，无需重启；应用前会自动生成「还原点 · 应用前（自动）」，随时可回滚
      </p>
    </template>

    <template #foot>
      <Button @click="$emit('close')">取消</Button>
      <Button variant="primary" :disabled="applying" @click="$emit('apply')">应用</Button>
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
.warn {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  color: var(--loss);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
}
.summary {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.summary li {
  display: grid;
  grid-template-columns: 96px minmax(0, 1fr);
  gap: 10px;
  align-items: center;
  padding: 6px 10px;
  border-radius: var(--r-sm);
  background: var(--bg-panel);
}
.summary__label {
  color: var(--text-muted);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
}
.summary__value {
  color: var(--text-primary);
  font-family: var(--font-body);
  font-size: var(--fs-xs);
}
.note {
  margin: 0;
  padding: 8px 10px;
  border-radius: var(--r-sm);
  background: var(--bg-panel);
  color: var(--text-muted);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  line-height: var(--lh-body, 1.45);
}
</style>

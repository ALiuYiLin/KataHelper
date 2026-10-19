<script setup lang="ts">
/**
 * 应用确认弹窗（设计稿 `fAd8B` Panel 2）。
 *
 * 警示条「将覆盖 XXX 当前的游戏内设置」+ 三项摘要（视频 / 按键映射 / HUD 音频）+
 * 「应用后立即生效，无需重启；应用前会自动生成还原点」+ [取消][应用]。
 *
 * 样式全部工具类化（原来 53 行 scoped CSS）；摘要行是 `96px + 1fr` 的两列栅格
 * （设计稿实测：行内边距 `6 10`、列间距 10、圆角 8）。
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
      <h3 class="title font-cjk text-md font-bold text-foreground">应用快照</h3>
      <p class="warn flex items-center gap-[6px] font-cjk text-xs text-loss">
        <AppIcon name="triangle-alert" :size="13" />
        <span>将覆盖 {{ accountLabel }} 当前的游戏内设置</span>
      </p>
    </template>

    <template #body>
      <ul class="summary flex flex-col gap-[6px]">
        <li
          class="grid grid-cols-[96px_minmax(0,1fr)] items-center gap-[10px] rounded-sm bg-panel px-[10px] py-[6px]">
          <span class="summary__label font-cjk text-xs text-subtle">视频</span>
          <span class="summary__value text-xs text-foreground">
            {{ summary?.video ?? '读取中…' }}
          </span>
        </li>
        <li
          class="grid grid-cols-[96px_minmax(0,1fr)] items-center gap-[10px] rounded-sm bg-panel px-[10px] py-[6px]">
          <span class="summary__label font-cjk text-xs text-subtle">按键映射</span>
          <span class="summary__value text-xs text-foreground">
            {{ summary?.keybinds ?? '读取中…' }}
          </span>
        </li>
        <li
          class="grid grid-cols-[96px_minmax(0,1fr)] items-center gap-[10px] rounded-sm bg-panel px-[10px] py-[6px]">
          <span class="summary__label font-cjk text-xs text-subtle">HUD / 音频</span>
          <span class="summary__value text-xs text-foreground">
            {{ summary?.hudAudio ?? '读取中…' }}
          </span>
        </li>
      </ul>

      <p
        class="note rounded-sm bg-panel px-[10px] py-2 font-cjk text-xs leading-[1.45] text-subtle">
        应用后立即生效，无需重启；应用前会自动生成「还原点 · 应用前（自动）」，随时可回滚
      </p>
    </template>

    <template #foot>
      <Button @click="$emit('close')">取消</Button>
      <Button variant="primary" :disabled="applying" @click="$emit('apply')">应用</Button>
    </template>
  </Modal>
</template>

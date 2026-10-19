<script setup lang="ts">
/**
 * 导出菜单（设计稿 `fAd8B` Panel 6 左）与版本不兼容提示（Panel 6 右）。
 *
 * 两个弹窗都是「一次性选择」，所以放同一个文件里；各 40–50 行。
 */
import AppIcon from '@renderer/components/AppIcon.vue'
import Button from '@renderer/components/Button.vue'
import Modal from '@renderer/components/Modal.vue'
import type { ExportMode } from './types'

defineProps<{
  exportOpen: boolean
  versionOpen: boolean
  fileVersion?: string
  currentVersion?: string
}>()

defineEmits<{ export: [mode: ExportMode]; retry: []; closeExport: []; closeVersion: [] }>()
</script>

<template>
  <!-- 导出菜单 -->
  <Modal :open="exportOpen" :width="420" title="导出快照" @close="$emit('closeExport')">
    <template #body>
      <button
        class="item flex h-[34px] w-full cursor-pointer items-center gap-2 rounded-sm px-[10px] text-left font-cjk text-xs text-muted-foreground hover:bg-hover hover:text-foreground"
        type="button"
        @click="$emit('export', 'file')">
        <AppIcon name="download" :size="13" />
        <span>导出为文件（.kata-snapshot）</span>
      </button>
      <button
        class="item flex h-[34px] w-full cursor-pointer items-center gap-2 rounded-sm px-[10px] text-left font-cjk text-xs text-muted-foreground hover:bg-hover hover:text-foreground"
        type="button"
        @click="$emit('export', 'code')">
        <AppIcon name="external-link" :size="13" />
        <span>复制分享码</span>
      </button>
      <button
        class="item flex h-[34px] w-full cursor-pointer items-center gap-2 rounded-sm px-[10px] text-left font-cjk text-xs text-muted-foreground hover:bg-hover hover:text-foreground"
        type="button"
        @click="$emit('export', 'json')">
        <AppIcon name="scroll-text" :size="13" />
        <span>复制为 JSON</span>
      </button>
    </template>
    <template #foot>
      <Button @click="$emit('closeExport')">取消</Button>
    </template>
  </Modal>

  <!-- 版本不兼容 -->
  <Modal :open="versionOpen" :width="420" title="这个快照暂时打不开" @close="$emit('closeVersion')">
    <template #body>
      <p class="hint font-cjk text-xs leading-[1.45] text-subtle">
        快照来自客户端 {{ fileVersion ?? '未知版本' }}，当前是
        {{ currentVersion ?? '未知版本' }}。继续导入可能会缺项。
      </p>
    </template>
    <template #foot>
      <Button @click="$emit('closeVersion')">查看更新</Button>
      <Button variant="primary" @click="$emit('retry')">仍要尝试</Button>
    </template>
  </Modal>
</template>

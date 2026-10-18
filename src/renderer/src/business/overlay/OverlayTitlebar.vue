<script setup lang="ts">
/** 悬浮小窗标题栏：英雄 chip / 分路 / 置顶·最小化·关闭。 */
import AppIcon from '@renderer/components/AppIcon.vue'

export interface OverlayTitlebarVm {
  championName: string
  championIcon?: string
  lane: string
  /** chip 的原生 title 文案 */
  title: string
  pinned: boolean
}

defineProps<{ vm: OverlayTitlebarVm }>()
const emit = defineEmits<{ togglePin: []; minimize: []; close: [] }>()
</script>

<template>
  <header class="titlebar">
    <span class="titlebar__chip" :title="vm.title">
      <i class="titlebar__av">
        <img v-if="vm.championIcon" :src="vm.championIcon" alt="" />
        <AppIcon v-else name="swords" :size="11" />
      </i>
      <span class="titlebar__name">{{ vm.championName || '未选英雄' }}</span>
    </span>
    <span class="titlebar__lane">{{ vm.lane || '—' }}</span>
    <span class="titlebar__spacer" />
    <button
      class="titlebar__btn"
      :class="{ 'titlebar__btn--on': vm.pinned }"
      type="button"
      title="置顶"
      @click="emit('togglePin')">
      <AppIcon name="pin" :size="13" />
    </button>
    <button class="titlebar__btn" type="button" title="最小化" @click="emit('minimize')">
      <AppIcon name="minus" :size="13" />
    </button>
    <button
      class="titlebar__btn titlebar__btn--close"
      type="button"
      title="关闭"
      @click="emit('close')">
      <AppIcon name="x" :size="13" />
    </button>
  </header>
</template>

<style scoped>
.titlebar {
  flex: none;
  display: flex;
  align-items: center;
  gap: 8px;
  height: 42px;
  padding: 0 8px 0 12px;
  background: var(--bg-elevated);
  -webkit-app-region: drag;
}

.titlebar__chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 8px 2px 2px;
  border-radius: 999px;
  background: var(--bg-panel);
  max-width: 220px;
}

.titlebar__av {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  overflow: hidden;
  background: var(--slot);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--text-secondary);
}

.titlebar__av img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.titlebar__name {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.titlebar__lane {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

.titlebar__spacer {
  flex: 1;
}

.titlebar__btn {
  -webkit-app-region: no-drag;
  width: 26px;
  height: 26px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 7px;
  color: var(--text-secondary);
  background: transparent;
  border: none;
  cursor: pointer;
}

.titlebar__btn:hover {
  background: var(--bg-hover);
  color: var(--text-primary);
}

.titlebar__btn--on {
  color: var(--blade-strong);
  background: var(--blade-soft);
}

.titlebar__btn--close:hover {
  background: var(--loss);
  color: #fff;
}
</style>

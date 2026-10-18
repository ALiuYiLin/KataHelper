<script setup lang="ts">
/** 悬浮小窗卡：三项开关真的存 localStorage 并立刻生效。 */
import AppIcon from '@renderer/components/AppIcon.vue'
import SettingsCard from './SettingsCard.vue'
import { useSettingsPage } from './useSettingsPage'

const { settings, openOverlayNow } = useSettingsPage()
</script>

<template>
  <SettingsCard title="悬浮小窗" sub="盖在游戏客户端上的符文与出装面板" :gap="12">
    <template #actions>
      <button class="icon-btn" type="button" title="立刻打开一次" @click="openOverlayNow">
        <AppIcon name="external-link" :size="14" />
      </button>
    </template>

    <div class="row">
      <div class="row__text">
        <h3 class="row__title">选人时自动打开</h3>
        <p class="row__desc">进入选人阶段（ChampSelect）时自动弹出，省得手动点</p>
      </div>
      <span class="row__flex" />
      <button
        class="switch"
        :class="{ 'switch--on': settings.overlayAutoOpen }"
        type="button"
        role="switch"
        :aria-checked="settings.overlayAutoOpen"
        @click="settings.overlayAutoOpen = !settings.overlayAutoOpen">
        <span class="switch__knob" />
      </button>
    </div>

    <div class="row">
      <div class="row__text">
        <h3 class="row__title">离开选人时自动关闭</h3>
        <p class="row__desc">只关「自动打开的」那一次，手动开的不动</p>
      </div>
      <span class="row__flex" />
      <button
        class="switch"
        :class="{ 'switch--on': settings.overlayAutoClose }"
        type="button"
        role="switch"
        :aria-checked="settings.overlayAutoClose"
        @click="settings.overlayAutoClose = !settings.overlayAutoClose">
        <span class="switch__knob" />
      </button>
    </div>

    <div class="row">
      <div class="row__text">
        <h3 class="row__title">默认置顶</h3>
        <p class="row__desc">自动打开时是否压在客户端最上层</p>
      </div>
      <span class="row__flex" />
      <button
        class="switch"
        :class="{ 'switch--on': settings.overlayPinned }"
        type="button"
        role="switch"
        :aria-checked="settings.overlayPinned"
        @click="settings.overlayPinned = !settings.overlayPinned">
        <span class="switch__knob" />
      </button>
    </div>
  </SettingsCard>
</template>

<style scoped>
.icon-btn {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border-radius: var(--r-sm);
  border: 1px solid var(--border);
  background: var(--bg-elevated);
  color: var(--text-secondary);
  cursor: pointer;
}
.icon-btn:hover {
  color: var(--text-primary);
  border-color: var(--border-strong);
}
</style>

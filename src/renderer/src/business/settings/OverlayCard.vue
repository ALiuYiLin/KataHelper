<script setup lang="ts">
/** 悬浮小窗卡：三项开关真的存 localStorage 并立刻生效。 */
import AppIcon from '@renderer/components/AppIcon.vue'
import { Switch } from '@renderer/components/shadcn/switch'
import SettingsCard from './SettingsCard.vue'
import { useSettingsPage } from './useSettingsPage'

const { settings, openOverlayNow } = useSettingsPage()
</script>

<template>
  <SettingsCard title="悬浮小窗" sub="盖在游戏客户端上的符文与出装面板" :gap="12">
    <template #actions>
      <button
        class="icon-btn inline-flex size-[30px] flex-none items-center justify-center rounded-sm border border-border bg-elevated text-muted-foreground hover:border-border-strong hover:text-foreground"
        type="button"
        title="立刻打开一次"
        @click="openOverlayNow">
        <AppIcon name="external-link" :size="14" />
      </button>
    </template>

    <div class="row flex min-w-0 items-center gap-[10px]">
      <div class="row__text flex min-w-0 flex-col gap-[2px]">
        <h3 class="row__title font-cjk text-sm font-semibold text-foreground">选人时自动打开</h3>
        <p class="row__desc font-cjk text-xs text-subtle">
          进入选人阶段（ChampSelect）时自动弹出，省得手动点
        </p>
      </div>
      <span class="row__flex flex-1" />
      <Switch v-model="settings.overlayAutoOpen" aria-label="选人时自动打开" />
    </div>

    <div class="row flex min-w-0 items-center gap-[10px]">
      <div class="row__text flex min-w-0 flex-col gap-[2px]">
        <h3 class="row__title font-cjk text-sm font-semibold text-foreground">
          离开选人时自动关闭
        </h3>
        <p class="row__desc font-cjk text-xs text-subtle">只关「自动打开的」那一次，手动开的不动</p>
      </div>
      <span class="row__flex flex-1" />
      <Switch v-model="settings.overlayAutoClose" aria-label="离开选人时自动关闭" />
    </div>

    <div class="row flex min-w-0 items-center gap-[10px]">
      <div class="row__text flex min-w-0 flex-col gap-[2px]">
        <h3 class="row__title font-cjk text-sm font-semibold text-foreground">默认置顶</h3>
        <p class="row__desc font-cjk text-xs text-subtle">自动打开时是否压在客户端最上层</p>
      </div>
      <span class="row__flex flex-1" />
      <Switch v-model="settings.overlayPinned" aria-label="默认置顶" />
    </div>
  </SettingsCard>
</template>

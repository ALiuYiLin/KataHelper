<script setup lang="ts">
/** 关于卡：当前版本。 */
import Chip from '@renderer/components/ui/Chip.vue'
import SettingsCard from './SettingsCard.vue'
import { useSettingsPage } from './useSettingsPage'

const { versionText, UPDATE_STATUS_MOCK } = useSettingsPage()
</script>
<template>
  <SettingsCard title="关于" sub="卡特助手 · Rift Report" :gap="12">
    <div class="row row--rail flex min-w-0 items-start justify-between gap-[10px]">
      <div class="row__text flex min-w-0 flex-col gap-[2px]">
        <h3 class="row__title font-cjk text-sm font-semibold text-foreground">当前版本</h3>
        <p class="row__desc font-cjk text-xs text-subtle">{{ versionText }}</p>
      </div>
      <Chip tone="win" :text="UPDATE_STATUS_MOCK" />
    </div>
  </SettingsCard>
</template>

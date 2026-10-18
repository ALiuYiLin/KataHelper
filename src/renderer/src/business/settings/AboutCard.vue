<script setup lang="ts">
/** 关于卡：当前版本。 */
import Chip from '@renderer/components/ui/Chip.vue'
import SettingsCard from './SettingsCard.vue'
import { useSettingsPage } from './useSettingsPage'

const { versionText, UPDATE_STATUS_MOCK } = useSettingsPage()
</script>
<template>
  <SettingsCard title="关于" sub="峡谷战报 · Rift Report" :gap="12">
    <div class="row row--rail">
      <div class="row__text">
        <h3 class="row__title">当前版本</h3>
        <p class="row__desc">{{ versionText }}</p>
      </div>
      <Chip tone="win" :text="UPDATE_STATUS_MOCK" />
    </div>
  </SettingsCard>
</template>

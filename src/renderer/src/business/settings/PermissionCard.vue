<script setup lang="ts">
/** 权限与连接卡（设计稿里没有这张，用来承载 isElevated / LCU 端口的真实状态）。 */
import AppIcon from '@renderer/components/AppIcon.vue'
import SettingsCard from './SettingsCard.vue'
import { useSettingsPage } from './useSettingsPage'

const { connected, configStore, elevated, relaunchAsAdmin } = useSettingsPage()
</script>
<template>
  <SettingsCard title="权限与连接" sub="客户端连接与系统权限" :gap="12">
    <div class="row row--rail">
      <div class="row__text">
        <h3 class="row__title">LCU 连接状态</h3>
        <p class="row__desc">
          {{ connected ? `已连接客户端 · 端口 ${configStore.appPort.value}` : '未连接客户端' }}
        </p>
      </div>
      <span class="dot" :class="{ 'dot--off': !connected }" />
    </div>

    <div class="row row--rail">
      <div class="row__text">
        <h3 class="row__title">管理员权限</h3>
        <p class="row__desc">
          {{ elevated ? '当前以管理员身份运行' : '客户端权限更高时需要管理员权限' }}
        </p>
      </div>
      <span v-if="elevated" class="state">
        <AppIcon name="circle-check" :size="14" class="state__icon" />
        <span class="state__text">已开启</span>
      </span>
      <button v-else class="ghost-btn" type="button" @click="relaunchAsAdmin">
        以管理员身份重启
      </button>
    </div>
  </SettingsCard>
</template>

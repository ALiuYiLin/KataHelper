<script setup lang="ts">
/** 权限与连接卡（设计稿里没有这张，用来承载 isElevated / LCU 端口的真实状态）。 */
import AppIcon from '@renderer/components/AppIcon.vue'
import SettingsCard from './SettingsCard.vue'
import { useSettingsPage } from './useSettingsPage'

const { connected, configStore, elevated, relaunchAsAdmin } = useSettingsPage()
</script>
<template>
  <SettingsCard title="权限与连接" sub="客户端连接与系统权限" :gap="12">
    <div class="row row--rail flex min-w-0 items-start justify-between gap-[10px]">
      <div class="row__text flex min-w-0 flex-col gap-[2px]">
        <h3 class="row__title font-cjk text-sm font-semibold text-foreground">LCU 连接状态</h3>
        <p class="row__desc font-cjk text-xs text-subtle">
          {{ connected ? `已连接客户端 · 端口 ${configStore.appPort.value}` : '未连接客户端' }}
        </p>
      </div>
      <span
        class="dot size-[7px] flex-none rounded-full"
        :class="connected ? 'bg-win' : 'bg-subtle dot--off'" />
    </div>

    <div class="row row--rail flex min-w-0 items-start justify-between gap-[10px]">
      <div class="row__text flex min-w-0 flex-col gap-[2px]">
        <h3 class="row__title font-cjk text-sm font-semibold text-foreground">管理员权限</h3>
        <p class="row__desc font-cjk text-xs text-subtle">
          {{ elevated ? '当前以管理员身份运行' : '客户端权限更高时需要管理员权限' }}
        </p>
      </div>
      <span v-if="elevated" class="state flex items-center gap-2">
        <AppIcon name="circle-check" :size="14" class="state__icon text-win" />
        <span class="state__text font-cjk text-xs text-muted-foreground">已开启</span>
      </span>
      <button
        v-else
        class="ghost-btn inline-flex h-[30px] flex-none items-center gap-[6px] rounded-sm border border-border bg-elevated px-[11px] font-cjk text-xs text-muted-foreground transition-[background,color] duration-150 ease-[cubic-bezier(.25,.1,.25,1)] hover:border-border-strong hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
        type="button"
        @click="relaunchAsAdmin">
        以管理员身份重启
      </button>
    </div>
  </SettingsCard>
</template>

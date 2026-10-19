<script setup lang="ts">
/** 常规卡：开机自启 / 托盘 / 关闭行为 / 语言。 */
import AppIcon from '@renderer/components/AppIcon.vue'
import { Switch } from '@renderer/components/shadcn/switch'
import SettingsCard from './SettingsCard.vue'
import { useSettingsPage } from './useSettingsPage'

const {
  launchAtLogin,
  launchAtLoginSupported,
  minimizeToTray,
  trayActive,
  quitOnClose,
  language,
  LANGUAGE_OPTIONS,
  currentLanguage
} = useSettingsPage()
</script>

<template>
  <SettingsCard title="常规" sub="启动行为与语言" :gap="12">
    <div class="row flex min-w-0 items-center gap-[10px]">
      <div class="row__text flex min-w-0 flex-col gap-[2px]">
        <h3 class="row__title font-cjk text-sm font-semibold text-foreground">开机自动启动</h3>
        <p class="row__desc font-cjk text-xs text-subtle">
          {{
            launchAtLoginSupported
              ? '登录系统后自动在后台运行'
              : '打包安装后才生效（开发模式下不能登记登录项）'
          }}
        </p>
      </div>
      <span class="row__flex flex-1" />
      <Switch v-model="launchAtLogin" aria-label="开机自动启动" />
    </div>

    <div class="row flex min-w-0 items-center gap-[10px]">
      <div class="row__text flex min-w-0 flex-col gap-[2px]">
        <h3 class="row__title font-cjk text-sm font-semibold text-foreground">最小化到系统托盘</h3>
        <p class="row__desc font-cjk text-xs text-subtle">
          关闭窗口时保留在托盘区，随时唤出（{{ trayActive ? '托盘已就绪' : '托盘未启用' }}）
        </p>
      </div>
      <span class="row__flex flex-1" />
      <Switch v-model="minimizeToTray" aria-label="最小化到系统托盘" />
    </div>

    <div class="row flex min-w-0 items-center gap-[10px]">
      <div class="row__text flex min-w-0 flex-col gap-[2px]">
        <h3 class="row__title font-cjk text-sm font-semibold text-foreground">
          关闭窗口时退出程序
        </h3>
        <p class="row__desc font-cjk text-xs text-subtle">关闭即结束进程，不再驻留后台</p>
      </div>
      <span class="row__flex flex-1" />
      <Switch v-model="quitOnClose" aria-label="关闭窗口时退出程序" />
    </div>

    <div class="row flex min-w-0 items-center gap-[10px]">
      <div class="row__text flex min-w-0 flex-col gap-[2px]">
        <h3 class="row__title font-cjk text-sm font-semibold text-foreground">界面语言</h3>
        <p class="row__desc font-cjk text-xs text-subtle">
          当前只支持简体中文（多语言需要整套 i18n，尚未接入）
        </p>
      </div>
      <span class="row__flex flex-1" />
      <label
        class="select relative inline-flex h-[30px] items-center gap-[6px] rounded-sm border border-border bg-elevated px-[10px]">
        <span class="select__value font-cjk text-xs text-muted-foreground">
          {{ currentLanguage }}
        </span>
        <select v-model="language" class="select__native absolute inset-0 cursor-pointer opacity-0">
          <option v-for="item in LANGUAGE_OPTIONS" :key="item.value" :value="item.value">
            {{ item.label }}
          </option>
        </select>
        <AppIcon name="chevron-down" :size="14" class="select__caret text-subtle" />
      </label>
    </div>
  </SettingsCard>
</template>

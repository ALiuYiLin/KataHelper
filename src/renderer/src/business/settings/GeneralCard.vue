<script setup lang="ts">
/** 常规卡：开机自启 / 托盘 / 关闭行为 / 语言。 */
import AppIcon from '@renderer/components/AppIcon.vue'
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
    <div class="row">
      <div class="row__text">
        <h3 class="row__title">开机自动启动</h3>
        <p class="row__desc">
          {{
            launchAtLoginSupported
              ? '登录系统后自动在后台运行'
              : '打包安装后才生效（开发模式下不能登记登录项）'
          }}
        </p>
      </div>
      <span class="row__flex" />
      <button
        class="switch"
        :class="{ 'switch--on': launchAtLogin }"
        type="button"
        role="switch"
        :aria-checked="launchAtLogin"
        @click="launchAtLogin = !launchAtLogin">
        <span class="switch__knob" />
      </button>
    </div>

    <div class="row">
      <div class="row__text">
        <h3 class="row__title">最小化到系统托盘</h3>
        <p class="row__desc">
          关闭窗口时保留在托盘区，随时唤出（{{ trayActive ? '托盘已就绪' : '托盘未启用' }}）
        </p>
      </div>
      <span class="row__flex" />
      <button
        class="switch"
        :class="{ 'switch--on': minimizeToTray }"
        type="button"
        role="switch"
        :aria-checked="minimizeToTray"
        @click="minimizeToTray = !minimizeToTray">
        <span class="switch__knob" />
      </button>
    </div>

    <div class="row">
      <div class="row__text">
        <h3 class="row__title">关闭窗口时退出程序</h3>
        <p class="row__desc">关闭即结束进程，不再驻留后台</p>
      </div>
      <span class="row__flex" />
      <button
        class="switch"
        :class="{ 'switch--on': quitOnClose }"
        type="button"
        role="switch"
        :aria-checked="quitOnClose"
        @click="quitOnClose = !quitOnClose">
        <span class="switch__knob" />
      </button>
    </div>

    <div class="row">
      <div class="row__text">
        <h3 class="row__title">界面语言</h3>
        <p class="row__desc">当前只支持简体中文（多语言需要整套 i18n，尚未接入）</p>
      </div>
      <span class="row__flex" />
      <label class="select">
        <span class="select__value">{{ currentLanguage }}</span>
        <select v-model="language" class="select__native">
          <option v-for="item in LANGUAGE_OPTIONS" :key="item.value" :value="item.value">
            {{ item.label }}
          </option>
        </select>
        <AppIcon name="chevron-down" :size="14" class="select__caret" />
      </label>
    </div>
  </SettingsCard>
</template>

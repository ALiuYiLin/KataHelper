<script setup lang="ts">
/** 数据与缓存卡：缓存占用 / 自动检查更新 / 刷新间隔。 */
import AppIcon from '@renderer/components/AppIcon.vue'
import SettingsCard from './SettingsCard.vue'
import { useSettingsPage } from './useSettingsPage'

const {
  cacheSizeText,
  cacheNote,
  cacheClearing,
  clearCache,
  autoCheckUpdate,
  refreshInterval,
  REFRESH_INTERVAL_OPTIONS,
  currentRefreshLabel
} = useSettingsPage()
</script>
<template>
  <SettingsCard title="数据与缓存" sub="本地存储与更新策略" :gap="12">
    <div class="row row--rail">
      <div class="row__text">
        <h3 class="row__title">缓存占用</h3>
        <p class="row__desc">战绩与图标缓存 {{ cacheSizeText }}</p>
      </div>
      <span
        v-if="cacheNote"
        class="cache-note"
        :class="cacheNote.ok ? 'cache-note--ok' : 'cache-note--fail'">
        {{ cacheNote.text }}
      </span>
      <button class="ghost-btn" type="button" :disabled="cacheClearing" @click="clearCache">
        <AppIcon name="trash-2" :size="13" />
        <span>清除</span>
      </button>
    </div>

    <div class="row row--rail">
      <div class="row__text">
        <h3 class="row__title">自动检查更新</h3>
        <p class="row__desc">发现新版本时在托盘提示</p>
      </div>
      <button
        class="switch"
        :class="{ 'switch--on': autoCheckUpdate }"
        type="button"
        role="switch"
        :aria-checked="autoCheckUpdate"
        @click="autoCheckUpdate = !autoCheckUpdate">
        <span class="switch__knob" />
      </button>
    </div>

    <div class="row row--rail">
      <div class="row__text">
        <h3 class="row__title">数据刷新间隔</h3>
        <p class="row__desc">战绩与榜单的自动拉取频率</p>
      </div>
      <label class="select">
        <span class="select__value">{{ currentRefreshLabel }}</span>
        <select v-model.number="refreshInterval" class="select__native">
          <option v-for="item in REFRESH_INTERVAL_OPTIONS" :key="item.value" :value="item.value">
            {{ item.label }}
          </option>
        </select>
        <AppIcon name="chevron-down" :size="14" class="select__caret" />
      </label>
    </div>
  </SettingsCard>
</template>

<script setup lang="ts">
/** 数据与缓存卡：缓存占用 / 自动检查更新 / 刷新间隔。 */
import AppIcon from '@renderer/components/AppIcon.vue'
import { Switch } from '@renderer/components/shadcn/switch'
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
    <div class="row row--rail flex min-w-0 items-start justify-between gap-[10px]">
      <div class="row__text flex min-w-0 flex-col gap-[2px]">
        <h3 class="row__title font-cjk text-sm font-semibold text-foreground">缓存占用</h3>
        <p class="row__desc font-cjk text-xs text-subtle">战绩与图标缓存 {{ cacheSizeText }}</p>
      </div>
      <span
        v-if="cacheNote"
        class="cache-note font-cjk text-xs text-subtle"
        :class="cacheNote.ok ? 'cache-note--ok text-win' : 'cache-note--fail text-loss'">
        {{ cacheNote.text }}
      </span>
      <button
        class="ghost-btn inline-flex h-[30px] flex-none items-center gap-[6px] rounded-sm border border-border bg-elevated px-[11px] font-cjk text-xs text-muted-foreground transition-[background,color] duration-150 ease-[cubic-bezier(.25,.1,.25,1)] hover:border-border-strong hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
        type="button"
        :disabled="cacheClearing"
        @click="clearCache">
        <AppIcon name="trash-2" :size="13" />
        <span>清除</span>
      </button>
    </div>

    <div class="row row--rail flex min-w-0 items-start justify-between gap-[10px]">
      <div class="row__text flex min-w-0 flex-col gap-[2px]">
        <h3 class="row__title font-cjk text-sm font-semibold text-foreground">自动检查更新</h3>
        <p class="row__desc font-cjk text-xs text-subtle">发现新版本时在托盘提示</p>
      </div>
      <Switch v-model="autoCheckUpdate" aria-label="自动检查更新" />
    </div>

    <div class="row row--rail flex min-w-0 items-start justify-between gap-[10px]">
      <div class="row__text flex min-w-0 flex-col gap-[2px]">
        <h3 class="row__title font-cjk text-sm font-semibold text-foreground">数据刷新间隔</h3>
        <p class="row__desc font-cjk text-xs text-subtle">战绩与榜单的自动拉取频率</p>
      </div>
      <label
        class="select relative inline-flex h-[30px] items-center gap-[6px] rounded-sm border border-border bg-elevated px-[10px]">
        <span class="select__value font-cjk text-xs text-muted-foreground">
          {{ currentRefreshLabel }}
        </span>
        <select
          v-model.number="refreshInterval"
          class="select__native absolute inset-0 cursor-pointer opacity-0">
          <option v-for="item in REFRESH_INTERVAL_OPTIONS" :key="item.value" :value="item.value">
            {{ item.label }}
          </option>
        </select>
        <AppIcon name="chevron-down" :size="14" class="select__caret text-subtle" />
      </label>
    </div>
  </SettingsCard>
</template>

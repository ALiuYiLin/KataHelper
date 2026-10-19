<script setup lang="ts">
/** 账号与大区卡：召唤师信息 + 默认大区 + 战绩数据来源。 */
import AppIcon from '@renderer/components/AppIcon.vue'
import Avatar from '@renderer/components/ui/Avatar.vue'
import SettingsCard from './SettingsCard.vue'
import { useSettingsPage } from './useSettingsPage'

const {
  summoner,
  summonerAvatarUrl,
  accountName,
  accountSub,
  refreshAccount,
  configStore,
  platformValue,
  platformGroups,
  dataSource,
  DATA_SOURCE_OPTIONS,
  currentDataSourceLabel
} = useSettingsPage()
</script>

<template>
  <SettingsCard title="账号与大区" sub="当前登录的召唤师" :gap="12">
    <div class="account flex items-center gap-[10px]">
      <Avatar
        :size="40"
        :radius="11"
        :initial="summoner.initial || '?'"
        :src="summonerAvatarUrl"
        color="var(--blade-gradient)" />
      <div class="account__info flex min-w-0 flex-1 flex-col gap-[2px]">
        <span
          class="account__name overflow-hidden text-ellipsis whitespace-nowrap font-cjk text-sm font-semibold text-foreground">
          {{ accountName }}
        </span>
        <span class="account__sub font-cjk text-xs text-subtle">{{ accountSub }}</span>
      </div>
      <button
        class="icon-btn inline-flex size-[30px] flex-none items-center justify-center rounded-sm border border-border bg-elevated text-muted-foreground hover:border-border-strong hover:text-foreground"
        type="button"
        title="刷新账号"
        @click="refreshAccount">
        <AppIcon name="refresh-cw" :size="15" />
      </button>
    </div>

    <div class="row row--rail flex min-w-0 items-start justify-between gap-[10px]">
      <div class="row__text flex min-w-0 flex-col gap-[2px]">
        <h3 class="row__title font-cjk text-sm font-semibold text-foreground">默认大区</h3>
        <p class="row__desc font-cjk text-xs text-subtle">启动时自动选择的服务器</p>
      </div>
      <label
        class="select relative inline-flex h-[30px] items-center gap-[6px] rounded-sm border border-border bg-elevated px-[10px]">
        <span class="select__value font-cjk text-xs text-muted-foreground">
          {{ configStore.platformName.value || '未获取到大区' }}
        </span>
        <select
          v-model="platformValue"
          class="select__native absolute inset-0 cursor-pointer opacity-0">
          <option value="" disabled>选择大区</option>
          <optgroup v-for="group in platformGroups" :key="group.tag" :label="group.tag">
            <option
              v-for="item in group.list"
              :key="`${group.tag}-${item.platformName}`"
              :value="`${item.platformId}|${item.platformName}`">
              {{ item.platformName }}
            </option>
          </optgroup>
        </select>
        <AppIcon name="chevron-down" :size="14" class="select__caret text-subtle" />
      </label>
    </div>

    <div class="row row--rail flex min-w-0 items-start justify-between gap-[10px]">
      <div class="row__text flex min-w-0 flex-col gap-[2px]">
        <h3 class="row__title font-cjk text-sm font-semibold text-foreground">战绩数据来源</h3>
        <p class="row__desc font-cjk text-xs text-subtle">本地 LCU 更快，OP.GG 数据更全</p>
      </div>
      <label
        class="select relative inline-flex h-[30px] items-center gap-[6px] rounded-sm border border-border bg-elevated px-[10px]">
        <span class="select__value font-cjk text-xs text-muted-foreground">
          {{ currentDataSourceLabel }}
        </span>
        <select
          v-model="dataSource"
          class="select__native absolute inset-0 cursor-pointer opacity-0">
          <option v-for="item in DATA_SOURCE_OPTIONS" :key="item.value" :value="item.value">
            {{ item.label }}
          </option>
        </select>
        <AppIcon name="chevron-down" :size="14" class="select__caret text-subtle" />
      </label>
    </div>
  </SettingsCard>
</template>

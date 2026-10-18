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
    <div class="account">
      <Avatar
        :size="40"
        :radius="11"
        :initial="summoner.initial || '?'"
        :src="summonerAvatarUrl"
        color="var(--blade-gradient)" />
      <div class="account__info">
        <span class="account__name">{{ accountName }}</span>
        <span class="account__sub">{{ accountSub }}</span>
      </div>
      <button class="icon-btn" type="button" title="刷新账号" @click="refreshAccount">
        <AppIcon name="refresh-cw" :size="15" />
      </button>
    </div>

    <div class="row row--rail">
      <div class="row__text">
        <h3 class="row__title">默认大区</h3>
        <p class="row__desc">启动时自动选择的服务器</p>
      </div>
      <label class="select">
        <span class="select__value">{{ configStore.platformName.value || '未获取到大区' }}</span>
        <select v-model="platformValue" class="select__native">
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
        <AppIcon name="chevron-down" :size="14" class="select__caret" />
      </label>
    </div>

    <div class="row row--rail">
      <div class="row__text">
        <h3 class="row__title">战绩数据来源</h3>
        <p class="row__desc">本地 LCU 更快，OP.GG 数据更全</p>
      </div>
      <label class="select">
        <span class="select__value">{{ currentDataSourceLabel }}</span>
        <select v-model="dataSource" class="select__native">
          <option v-for="item in DATA_SOURCE_OPTIONS" :key="item.value" :value="item.value">
            {{ item.label }}
          </option>
        </select>
        <AppIcon name="chevron-down" :size="14" class="select__caret" />
      </label>
    </div>
  </SettingsCard>
</template>

<style scoped>
.account {
  display: flex;
  align-items: center;
  gap: 10px;
}
.account__info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1;
}
.account__name {
  font-family: var(--font-cn);
  font-size: var(--fs-sm);
  font-weight: 600;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.account__sub {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.icon-btn {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border-radius: var(--r-sm);
  border: 1px solid var(--border);
  background: var(--bg-elevated);
  color: var(--text-secondary);
  cursor: pointer;
}
.icon-btn:hover {
  color: var(--text-primary);
  border-color: var(--border-strong);
}
</style>

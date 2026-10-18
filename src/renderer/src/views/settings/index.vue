<script setup lang="ts">
/**
 * 设置 · 偏好与外观（设计稿帧 YTpuS，赤刃变体）。
 *
 * 拆分后这里只做**组合**：
 * - 未连接态 → `StatusCard`
 * - 左栏：`AppearanceCard` / `SnapshotCard`（游戏设置快照）/ `GeneralCard` / `OverlayCard`
 * - 右栏：`AccountCard` / `PermissionCard` / `DataCacheCard` / `AboutCard`
 *
 * 所有状态与动作集中在 `business/settings/useSettingsPage.ts`（单例）。
 */
import { onMounted } from 'vue'
import StatusCard from '@renderer/components/ui/StatusCard.vue'
import SnapshotCard from '@renderer/business/game-setting/SnapshotCard.vue'
import AppearanceCard from '@renderer/business/settings/AppearanceCard.vue'
import GeneralCard from '@renderer/business/settings/GeneralCard.vue'
import OverlayCard from '@renderer/business/settings/OverlayCard.vue'
import AccountCard from '@renderer/business/settings/AccountCard.vue'
import PermissionCard from '@renderer/business/settings/PermissionCard.vue'
import DataCacheCard from '@renderer/business/settings/DataCacheCard.vue'
import AboutCard from '@renderer/business/settings/AboutCard.vue'
import { useSettingsPage } from '@renderer/business/settings/useSettingsPage'

const { lcuConnected, lcuChecking, lcuError, onStatusAction, init } = useSettingsPage()

onMounted(() => {
  void init()
})
</script>

<template>
  <div class="page" :class="{ 'page--status': !lcuConnected }">
    <!-- 未连接态（设计稿 D6h8C）：整页覆盖，下面的左右两栏不渲染 -->
    <StatusCard
      v-if="!lcuConnected"
      :state="lcuChecking ? 'loading' : 'disconnected'"
      :sub="lcuError || undefined"
      @action="onStatusAction" />

    <template v-else>
      <!-- LeftColumn -->
      <div class="page__left scroll-thin">
        <AppearanceCard />
        <SnapshotCard />
        <GeneralCard />
        <OverlayCard />
      </div>

      <!-- RightRail -->
      <aside class="page__rail">
        <AccountCard />
        <PermissionCard />
        <DataCacheCard />
        <AboutCard />
      </aside>
    </template>
  </div>
</template>

<style scoped>
/* 对应设计稿 Content：左右两列，gap 20 */
.page {
  flex: 1;
  display: flex;
  gap: 20px;
  min-width: 0;
}
/* 未连接态（设计稿 D6h8C）：整页只剩一张状态卡，撑满内容区宽度 */
.page--status {
  flex-direction: column;
}
/* 左栏是滚动容器（设计稿 LeftScroll：clip + 3px 覆盖式滚动条） */
.page__left {
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding-right: 4px;
}
.page__rail {
  flex: none;
  width: 300px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
</style>

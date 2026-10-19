<script setup lang="ts">
/**
 * 游戏设置快照卡片（设计稿 `YTpuS` 设置页左栏 / `fAd8B` 四态 + 导入导出）。
 *
 * 拆分后这里只做**组合**：
 * - `useSnapshots()` —— 列表/保存/应用/详情/导入/导出的状态与 IPC
 * - `SnapshotRow` —— 单行
 * - `SnapshotDetailDialog` / `SaveSnapshotDialog` / `ApplyConfirmDialog` /
 *   `ImportSnapshotDialog` / `SnapshotExportDialogs` —— 六个弹窗
 * - `Button` / `Modal` / `EmptyState`（通用件）
 */
import AppIcon from '@renderer/components/AppIcon.vue'
import SettingsCard from '@renderer/business/settings/SettingsCard.vue'
import Button from '@renderer/components/Button.vue'
import { useSnapshots } from './useSnapshots'
import SnapshotRow from './SnapshotRow.vue'
import SnapshotDetailDialog from './SnapshotDetailDialog.vue'
import SaveSnapshotDialog from './SaveSnapshotDialog.vue'
import ApplyConfirmDialog from './ApplyConfirmDialog.vue'
import ImportSnapshotDialog from './ImportSnapshotDialog.vue'
import SnapshotExportDialogs from './SnapshotExportDialogs.vue'
import { computed } from 'vue'

const s = useSnapshots()

/** 详情弹窗的单行元信息（账号 · 时间 · 大小 · 项数 · N 项差异） */
const detailMetaText = computed(() => {
  const meta = s.detailMeta.value
  if (!meta) return ''
  const account = meta.sourceAccount?.gameName
    ? `${meta.sourceAccount.gameName}#${meta.sourceAccount.tagLine ?? ''}`
    : '未知账号'
  const parts = [
    account,
    s.formatTime(meta.createdAt),
    s.formatSize(meta),
    `${s.totalItems(meta)} 项`
  ]
  if (s.detail.value) parts.push(`${s.detail.value.count} 项差异`)
  return parts.join(' · ')
})
</script>

<template>
  <SettingsCard
    title="游戏设置快照"
    sub="把当前账号的游戏内设置存成本地快照，换号后一键恢复"
    icon="settings-2"
    :gap="16">
    <template #actions>
      <Button size="lg" @click="s.openImport()">
        <AppIcon name="upload" :size="13" />
        <span>导入</span>
      </Button>
      <Button
        variant="primary"
        size="lg"
        :disabled="!s.canUse.value || s.saving.value"
        :title="s.canUse.value ? '把当前设置存成快照' : '需要先启动客户端'"
        @click="s.openSave()">
        <AppIcon name="download" :size="13" />
        <span>保存当前</span>
      </Button>
    </template>

    <!-- 空态（Panel 4） -->
    <div
      v-if="!s.snapshots.value.length && !s.loading.value"
      class="empty flex flex-col gap-2 pt-[18px] pb-1">
      <h3 class="empty__title font-cjk text-base font-semibold text-foreground">还没有快照</h3>
      <p class="empty__desc max-w-[560px] font-cjk text-xs leading-[1.45] text-subtle">
        保存一次当前账号的游戏设置，换号后一键搬过去 —— 分辨率、画质、HUD、键位全都不用重配。
      </p>
      <div class="empty__actions mt-1 flex gap-2">
        <Button variant="primary" size="md" @click="s.openSave()">保存当前</Button>
        <Button size="md" title="快照只存本机，不上传、不同步">了解快照存哪</Button>
      </div>
    </div>

    <template v-else>
      <div
        class="table-head grid grid-cols-[minmax(0,1fr)_190px_130px_80px] gap-[18px] border-b border-border pt-[3px] pb-[9px] font-cjk text-xs text-subtle">
        <span class="col col--name">名称</span>
        <span class="col col--account">来源账号</span>
        <span class="col col--time">时间</span>
        <span class="col col--size">大小</span>
      </div>

      <ul class="list flex flex-col gap-[10px]">
        <SnapshotRow
          v-for="item in s.snapshots.value"
          :key="item.id"
          :item="item"
          :applying="s.applyingId.value === item.id"
          :disabled="!s.canUse.value || s.inGame.value"
          :detail-open="s.detailId.value === item.id"
          :time-text="s.formatTime(item.createdAt)"
          :size-text="s.formatSize(item)"
          @apply="s.openConfirm(item)"
          @detail="s.detailId.value === item.id ? s.closeDetail() : s.openDetail(item.id)"
          @remove="s.remove(item)" />
      </ul>
    </template>

    <!-- 应用结果 / 错误 / 提示 -->
    <p
      v-if="s.report.value"
      class="report flex items-center gap-2 font-cjk text-xs"
      :class="s.report.value.ok ? 'text-win' : 'report--warn text-loss'">
      <AppIcon :name="s.report.value.ok ? 'circle-check' : 'triangle-alert'" :size="13" />
      <span>
        {{ s.report.value.ok ? '应用完成' : '部分写入失败' }} · 修改 {{ s.report.value.changed }} 项
        · {{ s.report.value.durationMs }} ms
        <template v-if="s.report.value.rejected.length">
          · {{ s.report.value.rejected.length }} 项被客户端拒绝（如
          {{ s.report.value.rejected[0].section }}.{{ s.report.value.rejected[0].key }}）
        </template>
      </span>
    </p>
    <p
      v-if="s.errorText.value"
      class="report report--warn flex items-center gap-2 font-cjk text-xs text-loss">
      <AppIcon name="triangle-alert" :size="13" />
      <span>{{ s.errorText.value }}</span>
    </p>
    <p v-if="s.toast.value" class="report flex items-center gap-2 font-cjk text-xs text-win">
      <AppIcon name="circle-check" :size="13" />
      <span>{{ s.toast.value }}</span>
    </p>

    <footer
      class="foot flex items-start gap-2 border-t border-border pt-[10px] font-cjk text-xs leading-[1.45] text-subtle">
      <AppIcon name="triangle-alert" :size="13" />
      <span>
        快照只存本机、不上传。包含视频 / 按键映射 / HUD / 音频 / 聊天
        五组设置；应用会覆盖当前账号的游戏内设置，并自动生成一条「应用前」还原点，可随时回滚。
      </span>
    </footer>

    <!-- 弹窗 -->
    <SaveSnapshotDialog
      v-model:name="s.saveName.value"
      v-model:scope="s.saveScope.value"
      :open="s.saveOpen.value"
      :account-label="s.accountLabel.value"
      :saving="s.saving.value"
      @save="s.doSave()"
      @close="s.saveOpen.value = false" />

    <ApplyConfirmDialog
      :open="s.confirmOpen.value"
      :account-label="s.accountLabel.value"
      :summary="s.confirmSummary.value"
      :applying="s.applyingId.value !== null"
      @apply="s.doApply()"
      @close="s.confirmOpen.value = false" />

    <SnapshotDetailDialog
      :open="Boolean(s.detailId.value)"
      :meta="s.detailMeta.value"
      :detail="s.detail.value"
      :account-label="s.accountLabel.value"
      :meta-text="detailMetaText"
      @apply="s.confirmOpen.value = true"
      @export="s.detailId.value && s.openExport(s.detailId.value)"
      @remove="s.detailMeta.value && s.remove(s.detailMeta.value)"
      @close="s.closeDetail()" />

    <ImportSnapshotDialog
      v-model:name="s.importName.value"
      :open="s.importOpen.value"
      :file-path="s.importFilePath.value"
      :preview="s.importPreview.value"
      :importing="s.importing.value"
      @pick="s.pickImportFile()"
      @import="s.doImport()"
      @close="s.importOpen.value = false" />

    <SnapshotExportDialogs
      :export-open="s.exportOpen.value"
      :version-open="s.versionOpen.value"
      :file-version="s.importPreview.value?.fileVersion"
      :current-version="s.importPreview.value?.currentVersion"
      @export="s.doExport($event)"
      @retry="s.attemptAnyway()"
      @close-export="s.exportOpen.value = false"
      @close-version="s.versionOpen.value = false" />
  </SettingsCard>
</template>

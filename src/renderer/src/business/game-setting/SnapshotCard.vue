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
  <section class="card card--gap-16 snapshot-card">
    <header class="snapshot-head">
      <AppIcon name="settings-2" :size="19" class="snapshot-card__icon" />
      <div class="snapshot-titles">
        <h2 class="snapshot-title">游戏设置快照</h2>
        <p class="snapshot-sub">把当前账号的游戏内设置存成本地快照，换号后一键恢复</p>
      </div>
      <span class="snapshot-flex" />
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
    </header>

    <!-- 空态（Panel 4） -->
    <div v-if="!s.snapshots.value.length && !s.loading.value" class="empty">
      <h3 class="empty__title">还没有快照</h3>
      <p class="empty__desc">
        保存一次当前账号的游戏设置，换号后一键搬过去 —— 分辨率、画质、HUD、键位全都不用重配。
      </p>
      <div class="empty__actions">
        <Button variant="primary" size="md" @click="s.openSave()">保存当前</Button>
        <Button size="md" title="快照只存本机，不上传、不同步">了解快照存哪</Button>
      </div>
    </div>

    <template v-else>
      <div class="table-head">
        <span class="col col--name">名称</span>
        <span class="col col--account">来源账号</span>
        <span class="col col--time">时间</span>
        <span class="col col--size">大小</span>
      </div>

      <ul class="list">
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
    <p v-if="s.report.value" class="report" :class="{ 'report--warn': !s.report.value.ok }">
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
    <p v-if="s.errorText.value" class="report report--warn">
      <AppIcon name="triangle-alert" :size="13" />
      <span>{{ s.errorText.value }}</span>
    </p>
    <p v-if="s.toast.value" class="report">
      <AppIcon name="circle-check" :size="13" />
      <span>{{ s.toast.value }}</span>
    </p>

    <footer class="foot">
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
  </section>
</template>

<style scoped>
/* 卡片的玻璃底 / padding / 圆角由设置页的 `.card` 提供（组件必须是单根节点） */
.snapshot-card {
  min-width: 0;
}
.snapshot-head {
  display: flex;
  align-items: center;
  gap: 11px;
}
.snapshot-titles {
  min-width: 0;
}
.snapshot-flex {
  flex: 1;
}
.snapshot-title {
  margin: 0;
  font-family: var(--font-cn);
  font-size: var(--fs-lg);
  font-weight: 700;
  color: var(--text-primary);
}
.snapshot-sub {
  margin: 2px 0 0;
  font-family: var(--font-cn);
  font-size: var(--fs-sm);
  color: var(--text-muted);
}
.snapshot-card__icon {
  flex: none;
  color: var(--accent);
}

.table-head {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 190px 130px 80px;
  gap: 18px;
  padding: 3px 0 9px;
  border-bottom: 1px solid var(--border);
  color: var(--text-muted);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
}
.col {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.empty {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 18px 0 4px;
}
.empty__title {
  margin: 0;
  font-family: var(--font-cn);
  font-size: var(--fs-base);
  font-weight: 600;
  color: var(--text-primary);
}
.empty__desc {
  margin: 0;
  max-width: 560px;
  color: var(--text-muted);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  line-height: var(--lh-body, 1.45);
}
.empty__actions {
  display: flex;
  gap: 8px;
  margin-top: 4px;
}

.report {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  color: var(--win);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
}
.report--warn {
  color: var(--loss);
}
.foot {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding-top: 10px;
  border-top: 1px solid var(--border);
  color: var(--text-muted);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  line-height: var(--lh-body, 1.45);
}
</style>

<script setup lang="ts">
/**
 * 游戏设置快照（设计稿 `todo.md` 第六节 · 设置页左栏第三张卡）。
 *
 * | 区域 | 内容 |
 * | --- | --- |
 * | Head | `sliders-horizontal` + 「游戏设置快照」+ 副标题 + 右侧主按钮「保存当前」 |
 * | 表头 | 名称 / 来源账号 190 / 时间 130 / 大小 80，`fs-xs` `text-muted` |
 * | 行 | 第一行：名称（fs-sm semibold）+ 可选「自动」标记 + 账号 + 时间 + 大小；第二行右对齐 [应用][详情][删除] |
 * | Foot | info + 「快照只存本机、不上传。应用会覆盖当前账号的游戏内设置，并自动生成一条「应用前」还原点，可随时回滚。」 |
 *
 * 数据来自主进程 `gameSettings:*` IPC（采集/列表/预览/应用/删除）。
 */
import { computed, onMounted, ref } from 'vue'
import AppIcon from '@renderer/components/AppIcon.vue'

interface SnapshotMeta {
  id: string
  label: string
  kind: 'manual' | 'restore-point'
  createdAt: number
  sourceAccount?: { gameName?: string; tagLine?: string }
  clientVersion?: string
  counts: { gameSettings: number; inputSettings: number; sections: number }
}

interface ApplyReport {
  ok: boolean
  changed: number
  rejected: Array<{ section: string; key: string; wanted: string | null; got: string | null }>
  durationMs: number
  message?: string
}

const api = window.api?.gameSettings

const snapshots = ref<SnapshotMeta[]>([])
const status = ref<Awaited<ReturnType<NonNullable<typeof api>['status']>> | null>(null)
const loading = ref(false)
const saving = ref(false)
const applyingId = ref<string | null>(null)
const errorText = ref('')
const report = ref<ApplyReport | null>(null)
const detailId = ref<string | null>(null)
const detail = ref<Awaited<ReturnType<NonNullable<typeof api>['preview']>> | null>(null)

const canUse = computed(() => Boolean(status.value?.ready))
const inGame = computed(() => status.value?.phase === 'InProgress')

async function refresh(): Promise<void> {
  if (!api) return
  loading.value = true
  try {
    const [list, info] = await Promise.all([api.list(), api.status()])
    snapshots.value = list as SnapshotMeta[]
    status.value = info
  } catch (error) {
    errorText.value = error instanceof Error ? error.message : String(error)
  } finally {
    loading.value = false
  }
}

async function createSnapshot(): Promise<void> {
  if (!api || saving.value) return
  saving.value = true
  errorText.value = ''
  try {
    const account = status.value?.account
    const label = `${account?.gameName ?? '当前账号'} · ${new Date().toLocaleString('zh-CN', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    })}`
    await api.create(label)
    await refresh()
  } catch (error) {
    errorText.value = error instanceof Error ? error.message : String(error)
  } finally {
    saving.value = false
  }
}

async function apply(id: string): Promise<void> {
  if (!api || applyingId.value) return
  applyingId.value = id
  errorText.value = ''
  report.value = null
  try {
    const result = await api.apply(id, { saveRestorePoint: true })
    report.value = result as ApplyReport
    await refresh()
  } catch (error) {
    errorText.value = error instanceof Error ? error.message : String(error)
  } finally {
    applyingId.value = null
  }
}

async function toggleDetail(id: string): Promise<void> {
  if (!api) return
  if (detailId.value === id) {
    detailId.value = null
    detail.value = null
    return
  }
  detailId.value = id
  detail.value = null
  try {
    detail.value = await api.preview(id)
  } catch (error) {
    errorText.value = error instanceof Error ? error.message : String(error)
  }
}

async function remove(id: string): Promise<void> {
  if (!api) return
  await api.remove(id)
  if (detailId.value === id) {
    detailId.value = null
    detail.value = null
  }
  await refresh()
}

function formatTime(createdAt: number): string {
  const date = new Date(createdAt)
  const pad = (value: number): string => String(value).padStart(2, '0')
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function formatSize(meta: SnapshotMeta): string {
  const bytes = (meta.counts.gameSettings + meta.counts.inputSettings) * 26
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

onMounted(() => {
  void refresh()
})
</script>

<template>
  <section class="card card--gap-16 snapshot-card">
    <header class="snapshot-head">
      <div class="snapshot-titles">
        <h2 class="snapshot-title">
          <AppIcon name="settings-2" :size="16" class="snapshot-card__icon" />
          游戏设置快照
        </h2>
        <p class="snapshot-sub">把当前账号的游戏内设置存成本地快照，换号后一键恢复</p>
      </div>
      <span class="snapshot-flex" />
      <button
        class="snap-primary"
        type="button"
        :disabled="!canUse || saving"
        :title="canUse ? '把当前 game.cfg / input.ini 存成快照' : '需要先启动客户端'"
        @click="createSnapshot">
        <AppIcon name="download" :size="13" />
        <span>{{ saving ? '保存中…' : '保存当前' }}</span>
      </button>
    </header>

    <!-- 表头 -->
    <div class="snap-table__head">
      <span class="snap-col snap-col--name">名称</span>
      <span class="snap-col snap-col--account">来源账号</span>
      <span class="snap-col snap-col--time">时间</span>
      <span class="snap-col snap-col--size">大小</span>
    </div>

    <p v-if="!snapshots.length && !loading" class="snap-empty">
      还没有快照。点右上角「保存当前」生成第一条。
    </p>

    <ul v-else class="snap-list">
      <li v-for="item in snapshots" :key="item.id" class="snap-row">
        <div class="snap-row__main">
          <span class="snap-col snap-col--name">
            <span class="snap-name">{{ item.label }}</span>
            <span v-if="item.kind === 'restore-point'" class="snap-auto">自动</span>
          </span>
          <span class="snap-col snap-col--account">
            {{ item.sourceAccount?.gameName ?? '未知账号' }}
            <template v-if="item.sourceAccount?.tagLine">
              #{{ item.sourceAccount.tagLine }}
            </template>
          </span>
          <span class="snap-col snap-col--time">{{ formatTime(item.createdAt) }}</span>
          <span class="snap-col snap-col--size">{{ formatSize(item) }}</span>
        </div>

        <div class="snap-row__actions">
          <button
            class="snap-apply"
            type="button"
            :disabled="!canUse || inGame || applyingId === item.id"
            :title="inGame ? '对局进行中，结束后再应用' : '应用这份快照'"
            @click="apply(item.id)">
            {{ applyingId === item.id ? '应用中…' : '应用' }}
          </button>
          <button class="snap-ghost" type="button" @click="toggleDetail(item.id)">
            {{ detailId === item.id ? '收起' : '详情' }}
          </button>
          <button class="snap-ghost snap-ghost--danger" type="button" @click="remove(item.id)">
            删除
          </button>
        </div>

        <div v-if="detailId === item.id" class="snap-detail">
          <p v-if="!detail" class="snap-detail__muted">正在比对当前设置…</p>
          <template v-else>
            <p class="snap-detail__muted">
              与当前相比有
              <b>{{ detail.count }}</b>
              项不同（游戏设置 {{ item.counts.gameSettings }} 项 / 按键
              {{ item.counts.inputSettings }} 项）
            </p>
            <ul v-if="detail.samples.length" class="snap-detail__list">
              <li
                v-for="sample in detail.samples.slice(0, 12)"
                :key="`${sample.section}.${sample.key}`">
                <span class="snap-detail__key">{{ sample.section }}.{{ sample.key }}</span>
                <span class="snap-detail__from">{{ sample.from ?? '（无）' }}</span>
                <span class="snap-detail__arrow">→</span>
                <span class="snap-detail__to">{{ sample.to }}</span>
              </li>
            </ul>
          </template>
        </div>
      </li>
    </ul>

    <p v-if="report" class="snap-report" :class="{ 'snap-report--warn': !report.ok }">
      <AppIcon :name="report.ok ? 'circle-check' : 'triangle-alert'" :size="13" />
      <span>
        {{ report.ok ? '应用完成' : '部分写入失败' }} · 修改 {{ report.changed }} 项 ·
        {{ report.durationMs }} ms
        <template v-if="report.rejected.length">
          · {{ report.rejected.length }} 项被客户端拒绝（如 {{ report.rejected[0].section }}.{{
            report.rejected[0].key
          }}）
        </template>
      </span>
    </p>

    <p v-if="errorText" class="snap-report snap-report--warn">
      <AppIcon name="triangle-alert" :size="13" />
      <span>{{ errorText }}</span>
    </p>

    <footer class="snap-foot">
      <AppIcon name="triangle-alert" :size="13" />
      <span>
        快照只存本机、不上传。应用会覆盖当前账号的游戏内设置，并自动生成一条「应用前」还原点，可随时回滚。
      </span>
    </footer>
  </section>
</template>

<style scoped>
.snapshot-card {
  min-width: 0;
}
.snapshot-head {
  display: flex;
  align-items: center;
  gap: 10px;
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
  margin: 4px 0 0;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.snapshot-card__icon {
  color: var(--accent);
  vertical-align: -2px;
  margin-right: 6px;
}
.snap-primary {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 12px;
  border: none;
  border-radius: var(--r-md);
  background: var(--accent);
  color: #fff;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  cursor: pointer;
}
.snap-primary:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.snap-table__head {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 190px 130px 80px;
  gap: 12px;
  padding-bottom: 8px;
  border-bottom: var(--stroke-1, 1px) solid var(--border);
  color: var(--text-muted);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
}

.snap-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.snap-row {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 0;
  border-bottom: var(--stroke-1, 1px) solid var(--border);
}
.snap-row__main {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 190px 130px 80px;
  gap: 12px;
  align-items: center;
}
.snap-col {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.snap-col--name {
  display: flex;
  align-items: center;
  gap: 6px;
}
.snap-name {
  font-size: var(--fs-sm);
  font-weight: 600;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.snap-auto {
  flex: none;
  padding: 1px 6px;
  border-radius: 5px;
  background: var(--accent-soft);
  color: var(--accent-strong);
  font-size: var(--fs-xs);
  font-weight: 600;
}
.snap-row__actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
.snap-apply {
  height: 26px;
  padding: 0 14px;
  border: none;
  border-radius: var(--r-sm);
  background: var(--accent);
  color: #fff;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  cursor: pointer;
}
.snap-apply:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.snap-ghost {
  height: 26px;
  padding: 0 12px;
  border-radius: var(--r-sm);
  border: 1px solid var(--border);
  background: var(--bg-elevated);
  color: var(--text-secondary);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  cursor: pointer;
}
.snap-ghost:hover {
  border-color: var(--border-strong);
  color: var(--text-primary);
}
.snap-ghost--danger {
  color: var(--loss);
}

.snap-detail {
  padding: 10px 12px;
  border-radius: var(--r-md);
  background: var(--bg-panel);
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.snap-detail__muted {
  margin: 0;
  color: var(--text-muted);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
}
.snap-detail__list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin: 0;
  padding: 0;
  list-style: none;
  font-family: var(--font-body);
  font-size: var(--fs-xs);
}
.snap-detail__list li {
  display: flex;
  gap: 8px;
  align-items: center;
  color: var(--text-secondary);
}
.snap-detail__key {
  flex: none;
  width: 220px;
  font-family: var(--font-body);
  color: var(--text-muted);
}
.snap-detail__from {
  color: var(--text-muted);
}
.snap-detail__arrow {
  color: var(--text-muted);
}
.snap-detail__to {
  color: var(--win);
  font-weight: 600;
}

.snap-empty {
  margin: 0;
  color: var(--text-muted);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
}
.snap-report {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  color: var(--win);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
}
.snap-report--warn {
  color: var(--loss);
}
.snap-foot {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding-top: 10px;
  border-top: var(--stroke-1, 1px) solid var(--border);
  color: var(--text-muted);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  line-height: var(--lh-body, 1.45);
}
</style>

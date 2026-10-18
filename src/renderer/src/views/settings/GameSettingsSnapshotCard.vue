<script setup lang="ts">
/**
 * 游戏设置快照（设计稿 `todo.md` 第 17–25 条 / `fAd8B` Panel 1–6）。
 *
 * 四个状态 + 导入导出 + 版本提示：
 * - Panel 1 保存命名：名称 + 四组「包含范围」勾选（**按键映射默认勾选、排第一**）
 * - Panel 2 应用确认：警示条 + 三项摘要 +「应用后立即生效，无需重启」
 * - Panel 3 快照详情：按分组对比「当前 / 快照」，只高亮有差异的项；动作栏 [应用][导出][删除]
 * - Panel 4 空态：一句话价值 + [保存当前] + [了解快照存哪]
 * - Panel 5 导入：拖拽区 + 文件预览 + 保存为 + [取消][导入]（导入只入库、不自动应用）
 * - Panel 6 导出菜单（文件 / 分享码 / JSON）与版本不兼容提示（[查看更新][仍要尝试]）
 */
import { computed, onMounted, ref } from 'vue'
import AppIcon from '@renderer/components/AppIcon.vue'
import { IMPORTANT_ORDER, gameSettingLabel, keybindLabel, sectionLabel } from './gameSettingsLabels'

interface SnapshotMeta {
  id: string
  format?: number
  label: string
  kind: 'manual' | 'restore-point'
  createdAt: number
  scope?: Record<string, boolean>
  bytes?: number
  sourceAccount?: { gameName?: string; tagLine?: string }
  clientVersion?: string
  counts: { gameSettings: number; inputSettings: number; sections: number }
}

interface DiffSample {
  section: string
  key: string
  from: string | null
  to: string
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
const status = ref<{
  ready: boolean
  phase: string
  configDir: string | null
  account?: { gameName?: string; tagLine?: string }
  error?: string
} | null>(null)
const loading = ref(false)
const saving = ref(false)
const applyingId = ref<string | null>(null)
const errorText = ref('')
const report = ref<ApplyReport | null>(null)

/* ---------------- 弹窗状态 ---------------- */

/** 保存命名（Panel 1） */
const saveOpen = ref(false)
const saveName = ref('')
const saveScope = ref({ keybinds: true, video: true, hud: true, chat: true })

/** 应用确认（Panel 2） */
const confirmOpen = ref(false)
const confirmTarget = ref<SnapshotMeta | null>(null)
const confirmSummary = ref<{ video: string; keybinds: string; hudAudio: string } | null>(null)

/** 详情（Panel 3） */
const detailId = ref<string | null>(null)
const detail = ref<{ count: number; samples: DiffSample[] } | null>(null)

/** 导出菜单（Panel 6） */
const exportOpen = ref(false)
const exportTargetId = ref<string | null>(null)
const toast = ref('')

/** 导入（Panel 5） */
const importOpen = ref(false)
const importing = ref(false)
const importFilePath = ref('')
const importPreview = ref<{
  ok: boolean
  incompatible?: boolean
  fileVersion?: string
  currentVersion?: string
  error?: string
  token?: string
  meta?: {
    label: string
    account?: string
    settings: number
    keybinds: number
    bytes: number
    clientVersion?: string
  }
} | null>(null)
const importName = ref('')

/** 版本不兼容（Panel 6 右） */
const versionOpen = ref(false)

const canUse = computed(() => Boolean(status.value?.ready))
const inGame = computed(() => status.value?.phase === 'InProgress')
const accountLabel = computed(() => {
  const account = status.value?.account
  if (!account?.gameName) return '当前账号'
  return `${account.gameName}#${account.tagLine ?? ''}`
})

/* ---------------- 数据 ---------------- */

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

function openSaveDialog(): void {
  if (!canUse.value) {
    errorText.value = '需要先启动英雄联盟客户端'
    return
  }
  const now = new Date()
  const pad = (value: number): string => String(value).padStart(2, '0')
  saveName.value = `${status.value?.account?.gameName ?? '当前账号'} · ${pad(
    now.getMonth() + 1
  )}/${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`
  // 设计稿：按键映射默认勾选
  saveScope.value = { keybinds: true, video: true, hud: true, chat: true }
  errorText.value = ''
  saveOpen.value = true
}

/** IPC 只能传结构化可克隆的数据，Vue 的响应式代理必须先拍平成纯对象 */
function toPlain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

async function doSave(): Promise<void> {
  if (!api || saving.value) return
  saving.value = true
  errorText.value = ''
  try {
    await api.create({ label: saveName.value, scope: toPlain(saveScope.value) })
    saveOpen.value = false
    await refresh()
  } catch (error) {
    errorText.value = error instanceof Error ? error.message : String(error)
  } finally {
    saving.value = false
  }
}

async function openConfirm(meta: SnapshotMeta): Promise<void> {
  if (!api) return
  if (inGame.value) {
    errorText.value = '对局进行中，结束后再应用'
    return
  }
  confirmTarget.value = meta
  confirmSummary.value = null
  confirmOpen.value = true
  try {
    confirmSummary.value = await api.summary(meta.id)
  } catch {
    confirmSummary.value = null
  }
}

async function doApply(): Promise<void> {
  const target = confirmTarget.value
  if (!api || !target || applyingId.value) return
  applyingId.value = target.id
  confirmOpen.value = false
  errorText.value = ''
  report.value = null
  try {
    report.value = (await api.apply(target.id, { saveRestorePoint: true })) as ApplyReport
    await refresh()
  } catch (error) {
    errorText.value = error instanceof Error ? error.message : String(error)
  } finally {
    applyingId.value = null
  }
}

const detailMeta = computed(
  () => snapshots.value.find((item) => item.id === detailId.value) ?? null
)

function closeDetail(): void {
  detailId.value = null
  detail.value = null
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

async function remove(meta: SnapshotMeta): Promise<void> {
  if (!api) return
  await api.remove(meta.id)
  if (detailId.value === meta.id) {
    detailId.value = null
    detail.value = null
  }
  await refresh()
}

/* ---------------- 导出 ---------------- */

function openExport(id: string): void {
  exportTargetId.value = id
  exportOpen.value = true
}

async function doExport(mode: 'file' | 'code' | 'json'): Promise<void> {
  const id = exportTargetId.value
  if (!api || !id) return
  exportOpen.value = false
  try {
    const result = await api.export(id, mode)
    if (mode === 'file') {
      toast.value = result.path ? `已导出到 ${result.path}` : '已取消导出'
    } else if (result.text) {
      await api.copy(result.text)
      toast.value = mode === 'code' ? '分享码已复制到剪贴板' : 'JSON 已复制到剪贴板'
    }
    setTimeout(() => {
      toast.value = ''
    }, 3200)
  } catch (error) {
    errorText.value = error instanceof Error ? error.message : String(error)
  }
}

/* ---------------- 导入 ---------------- */

function openImport(): void {
  importFilePath.value = ''
  importPreview.value = null
  importName.value = ''
  errorText.value = ''
  importOpen.value = true
}

async function pickImportFile(): Promise<void> {
  if (!api) return
  const path = await api.pickFile()
  if (!path) return
  await inspectFile(path)
}

async function inspectFile(path: string): Promise<void> {
  if (!api) return
  importFilePath.value = path
  importPreview.value = null
  importing.value = true
  try {
    const preview = await api.inspect({ filePath: path })
    importPreview.value = preview
    importName.value = preview.meta?.label ?? ''
    if (preview.incompatible) versionOpen.value = true
  } catch (error) {
    errorText.value = error instanceof Error ? error.message : String(error)
  } finally {
    importing.value = false
  }
}

async function doImport(): Promise<void> {
  const preview = importPreview.value
  if (!api || !preview?.token) return
  importing.value = true
  try {
    await api.importSnapshot({ token: preview.token, label: importName.value })
    importOpen.value = false
    versionOpen.value = false
    await refresh()
    toast.value = '已导入，需要手动点「应用」才生效'
    setTimeout(() => {
      toast.value = ''
    }, 3200)
  } catch (error) {
    errorText.value = error instanceof Error ? error.message : String(error)
  } finally {
    importing.value = false
  }
}

/* ---------------- 详情分组（Panel 3） ---------------- */

const GROUP_OF_SECTION: Record<string, string> = {
  General: '视频',
  Performance: '视频',
  GameEvents: '按键映射',
  HUDEvents: '按键映射',
  Quickbinds: '按键映射',
  ShopEvents: '按键映射',
  WASD: '按键映射',
  PracticeToolEvents: '按键映射',
  HUD: 'HUD',
  TFTHUD: 'HUD',
  FloatingText: 'HUD',
  LossOfControl: 'HUD',
  Accessibility: 'HUD',
  ColorPalette: 'HUD',
  Volume: '音频',
  Voice: '音频',
  Chat: '聊天',
  TFTChat: '聊天',
  ItemShop: '聊天',
  Replay: '其他'
}

/** 单行元信息（避免模板换行产生多余空格） */
const detailMetaText = computed(() => {
  const meta = detailMeta.value
  if (!meta) return ''
  const account = meta.sourceAccount?.gameName
    ? `${meta.sourceAccount.gameName}#${meta.sourceAccount.tagLine ?? ''}`
    : '未知账号'
  const parts = [account, formatTime(meta.createdAt), formatSize(meta), `${totalItems(meta)} 项`]
  if (detail.value) parts.push(`${detail.value.count} 项差异`)
  return parts.join(' · ')
})

interface DetailRow {
  key: string
  label: string
  from: string
  to: string
}

function sampleOf(samples: DiffSample[], section: string, key: string): DiffSample | undefined {
  return samples.find((each) => each.section === section && each.key === key)
}

/**
 * 没有专门翻译时的值归一化：
 * - `true` / `false` → `1` / `0`（LCU 回读布尔是 true，文件里是 1）
 * - float32 噪声 `0.7200000286102295` → `0.72`
 */
function normalizeGeneric(raw: string): string {
  const text = raw.trim()
  if (text === 'true') return '1'
  if (text === 'false') return '0'
  const value = Number(text)
  if (Number.isFinite(value) && text !== '') return String(Math.round(value * 1000) / 1000)
  return text
}

/**
 * 详情表数据（设计稿 Panel 3）：分组 → 项目行。
 * - `General.Width` + `General.Height` 合成一行「分辨率」（1920×1080 → 2560×1440）
 * - `Performance.ShadowQuality` 的值翻成档位中文（中 / 高 / 极高）
 * - 其余按 KEY_LABELS 取中文名，取不到退回 `分区.键`
 */
const groupedDiff = computed(() => {
  const samples = detail.value?.samples ?? []
  const groups = new Map<string, DetailRow[]>()
  const push = (group: string, row: DetailRow): void => {
    const list = groups.get(group) ?? []
    list.push(row)
    groups.set(group, list)
  }

  const width = sampleOf(samples, 'General', 'Width')
  const height = sampleOf(samples, 'General', 'Height')
  const mergedResolution = Boolean(width && height)
  if (width && height) {
    push('视频', {
      key: 'General.Resolution',
      label: '分辨率',
      from: `${width.from ?? '?'}×${height.from ?? '?'}`,
      to: `${width.to}×${height.to}`
    })
  }

  for (const sample of samples) {
    if (
      mergedResolution &&
      sample.section === 'General' &&
      (sample.key === 'Width' || sample.key === 'Height')
    ) {
      continue
    }
    const group = GROUP_OF_SECTION[sample.section] ?? '其他'
    // 中文名：设置表优先 → 热键规则 → 兜底「分区 · 键名」
    const meta = gameSettingLabel(sample.section, sample.key)
    const label =
      meta?.label ??
      (sample.section === 'GameEvents'
        ? keybindLabel(sample.key)
        : `${sectionLabel(sample.section)} · ${sample.key}`)
    const translate = meta?.value
    const fromText =
      sample.from === null
        ? '（无）'
        : translate
          ? translate(sample.from)
          : normalizeGeneric(sample.from)
    const toText = translate ? translate(sample.to) : normalizeGeneric(sample.to)
    // 原始值可能不同但语义相同（`true` vs `1`、`0.72` vs `0.7200`）—— 翻译后一样就不算差异
    if (fromText === toText) continue
    push(group, {
      key: `${sample.section}.${sample.key}`,
      label,
      from: fromText,
      to: toText
    })
  }

  const order = ['视频', '按键映射', 'HUD', '音频', '聊天', '其他']
  return order
    .filter((name) => groups.has(name))
    .map((name) => ({ name, rows: groups.get(name) ?? [] }))
})

/** 重要项（按设计稿的阅读顺序），其余差异收进「其他 N 项」 */
const importantRows = computed(() => {
  const all = groupedDiff.value.flatMap((group) => group.rows)
  const byKey = new Map(all.map((row) => [row.key, row]))
  const picked: DetailRow[] = []
  for (const key of IMPORTANT_ORDER) {
    const row = byKey.get(key)
    if (row) {
      picked.push(row)
      byKey.delete(key)
    }
  }
  return picked
})

const otherRows = computed(() => {
  const important = new Set(importantRows.value.map((row) => row.key))
  const rest = groupedDiff.value.flatMap((group) =>
    group.rows.filter((row) => !important.has(row.key))
  )
  return rest
})

const showOthers = ref(false)

function formatTime(createdAt: number): string {
  const date = new Date(createdAt)
  const pad = (value: number): string => String(value).padStart(2, '0')
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(
    date.getMinutes()
  )}`
}

function formatSize(meta: SnapshotMeta): string {
  const bytes = meta.bytes ?? (meta.counts.gameSettings + meta.counts.inputSettings) * 26
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

function totalItems(meta: SnapshotMeta): number {
  return meta.counts.gameSettings + meta.counts.inputSettings
}

function attemptAnyway(): void {
  versionOpen.value = false
  importOpen.value = true
}

onMounted(() => {
  void refresh()
})
</script>

<template>
  <section class="card card--gap-16 snapshot-card">
    <!-- ===== Head：导入 + 保存当前 ===== -->
    <header class="snapshot-head">
      <AppIcon name="settings-2" :size="19" class="snapshot-card__icon" />
      <div class="snapshot-titles">
        <h2 class="snapshot-title">游戏设置快照</h2>
        <p class="snapshot-sub">把当前账号的游戏内设置存成本地快照，换号后一键恢复</p>
      </div>
      <span class="snapshot-flex" />
      <button class="snap-ghost" type="button" @click="openImport">
        <AppIcon name="upload" :size="13" />
        <span>导入</span>
      </button>
      <button
        class="snap-primary"
        type="button"
        :disabled="!canUse || saving"
        :title="canUse ? '把当前设置存成快照' : '需要先启动客户端'"
        @click="openSaveDialog">
        <AppIcon name="download" :size="13" />
        <span>保存当前</span>
      </button>
    </header>

    <!-- ===== Panel 4 空态 ===== -->
    <div v-if="!snapshots.length && !loading" class="snap-empty">
      <h3 class="snap-empty__title">还没有快照</h3>
      <p class="snap-empty__desc">
        保存一次当前账号的游戏设置，换号后一键搬过去 —— 分辨率、画质、HUD、键位全都不用重配。
      </p>
      <div class="snap-empty__actions">
        <button class="snap-primary" type="button" @click="openSaveDialog">保存当前</button>
        <button class="snap-ghost" type="button" title="快照只存本机，不上传、不同步">
          了解快照存哪
        </button>
      </div>
    </div>

    <template v-else>
      <!-- ===== 表头 ===== -->
      <div class="snap-table__head">
        <span class="snap-col snap-col--name">名称</span>
        <span class="snap-col snap-col--account">来源账号</span>
        <span class="snap-col snap-col--time">时间</span>
        <span class="snap-col snap-col--size">大小</span>
      </div>

      <ul class="snap-list">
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
              @click="openConfirm(item)">
              {{ applyingId === item.id ? '应用中…' : '应用' }}
            </button>
            <button class="snap-ghost" type="button" @click="toggleDetail(item.id)">
              {{ detailId === item.id ? '收起' : '详情' }}
            </button>
            <button class="snap-ghost snap-ghost--danger" type="button" @click="remove(item)">
              删除
            </button>
          </div>
        </li>
      </ul>
    </template>

    <!-- 应用结果 / 错误 / 提示 -->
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
    <p v-if="toast" class="snap-report">
      <AppIcon name="circle-check" :size="13" />
      <span>{{ toast }}</span>
    </p>

    <!-- ===== Foot（第 24 条：五组设置） ===== -->
    <footer class="snap-foot">
      <AppIcon name="triangle-alert" :size="13" />
      <span>
        快照只存本机、不上传。包含视频 / 按键映射 / HUD / 音频 / 聊天
        五组设置；应用会覆盖当前账号的游戏内设置，并自动生成一条「应用前」还原点，可随时回滚。
      </span>
    </footer>
    <!-- ===== 四个状态弹窗 ===== -->
    <!-- ===== Panel 1 保存命名 ===== -->
    <Teleport to="body">
      <div v-if="saveOpen" class="snap-modal" @click.self="saveOpen = false">
        <div class="snap-modal__card">
          <header class="snap-modal__head">
            <h3 class="snap-modal__title">保存快照：命名 + 选择包含范围</h3>
            <p class="snap-modal__sub">来源 {{ accountLabel }}</p>
          </header>

          <label class="snap-field">
            <span class="snap-field__label">名称</span>
            <input
              v-model="saveName"
              class="snap-input"
              type="text"
              placeholder="直播用 · 高画质" />
          </label>

          <div class="snap-scope">
            <label class="snap-scope__row">
              <input v-model="saveScope.keybinds" type="checkbox" />
              <span class="snap-scope__body">
                <span class="snap-scope__name">按键映射</span>
                <span class="snap-scope__desc">
                  键位 / 快捷施法 / 鼠标灵敏度 —— 同一台电脑换号，键位保持一致
                </span>
              </span>
            </label>
            <label class="snap-scope__row">
              <input v-model="saveScope.video" type="checkbox" />
              <span class="snap-scope__body">
                <span class="snap-scope__name">视频与画面</span>
                <span class="snap-scope__desc">分辨率 / 画质 / 帧率上限</span>
              </span>
            </label>
            <label class="snap-scope__row">
              <input v-model="saveScope.hud" type="checkbox" />
              <span class="snap-scope__body">
                <span class="snap-scope__name">HUD 与音频</span>
                <span class="snap-scope__desc">界面缩放 / 飘字 / 主音量</span>
              </span>
            </label>
            <label class="snap-scope__row">
              <input v-model="saveScope.chat" type="checkbox" />
              <span class="snap-scope__body">
                <span class="snap-scope__name">聊天与社交</span>
                <span class="snap-scope__desc">屏蔽表情 / 队伍频道</span>
              </span>
            </label>
          </div>

          <footer class="snap-modal__foot">
            <button class="snap-ghost" type="button" @click="saveOpen = false">取消</button>
            <button class="snap-primary" type="button" :disabled="saving" @click="doSave">
              {{ saving ? '保存中…' : '保存快照' }}
            </button>
          </footer>
        </div>
      </div>
    </Teleport>

    <!-- ===== Panel 2 应用确认 ===== -->
    <Teleport to="body">
      <div v-if="confirmOpen" class="snap-modal" @click.self="confirmOpen = false">
        <div class="snap-modal__card">
          <header class="snap-modal__head">
            <h3 class="snap-modal__title">应用快照</h3>
            <p class="snap-modal__warn">
              <AppIcon name="triangle-alert" :size="13" />
              <span>将覆盖 {{ accountLabel }} 当前的游戏内设置</span>
            </p>
          </header>

          <ul class="snap-summary">
            <li>
              <span class="snap-summary__label">视频</span>
              <span class="snap-summary__value">{{ confirmSummary?.video ?? '读取中…' }}</span>
            </li>
            <li>
              <span class="snap-summary__label">按键映射</span>
              <span class="snap-summary__value">{{ confirmSummary?.keybinds ?? '读取中…' }}</span>
            </li>
            <li>
              <span class="snap-summary__label">HUD / 音频</span>
              <span class="snap-summary__value">{{ confirmSummary?.hudAudio ?? '读取中…' }}</span>
            </li>
          </ul>

          <p class="snap-modal__note">
            应用后立即生效，无需重启；应用前会自动生成「还原点 · 应用前（自动）」，随时可回滚
          </p>

          <footer class="snap-modal__foot">
            <button class="snap-ghost" type="button" @click="confirmOpen = false">取消</button>
            <button
              class="snap-primary"
              type="button"
              :disabled="applyingId !== null"
              @click="doApply">
              应用
            </button>
          </footer>
        </div>
      </div>
    </Teleport>

    <!-- ===== Panel 6 左：导出菜单 ===== -->
    <Teleport to="body">
      <div v-if="exportOpen" class="snap-modal" @click.self="exportOpen = false">
        <div class="snap-modal__card snap-modal__card--sm">
          <h3 class="snap-modal__title">导出快照</h3>
          <ul class="snap-menu">
            <li>
              <button type="button" class="snap-menu__item" @click="doExport('file')">
                <AppIcon name="download" :size="13" />
                <span>导出为文件（.kata-snapshot）</span>
              </button>
            </li>
            <li>
              <button type="button" class="snap-menu__item" @click="doExport('code')">
                <AppIcon name="external-link" :size="13" />
                <span>复制分享码</span>
              </button>
            </li>
            <li>
              <button type="button" class="snap-menu__item" @click="doExport('json')">
                <AppIcon name="scroll-text" :size="13" />
                <span>复制为 JSON</span>
              </button>
            </li>
          </ul>
          <footer class="snap-modal__foot">
            <button class="snap-ghost" type="button" @click="exportOpen = false">取消</button>
          </footer>
        </div>
      </div>
    </Teleport>

    <!-- ===== Panel 5 导入 ===== -->
    <Teleport to="body">
      <div v-if="importOpen" class="snap-modal" @click.self="importOpen = false">
        <div class="snap-modal__card">
          <header class="snap-modal__head">
            <h3 class="snap-modal__title">导入快照</h3>
            <p class="snap-modal__sub">导入只入库、不自动应用；确认无误后再手动点「应用」</p>
          </header>

          <button class="snap-drop" type="button" @click="pickImportFile">
            <AppIcon name="upload" :size="20" />
            <span class="snap-drop__title">拖拽 .kata-snapshot 到这里，或点击选择文件</span>
            <span class="snap-drop__sub">
              {{ importFilePath || '支持 .kata-snapshot / .json' }}
            </span>
          </button>

          <div v-if="importing" class="snap-detail__muted">正在解析…</div>
          <div v-else-if="importPreview && !importPreview.ok" class="snap-report snap-report--warn">
            <AppIcon name="triangle-alert" :size="13" />
            <span>{{ importPreview.error }}</span>
          </div>
          <div v-else-if="importPreview?.meta" class="snap-preview">
            <div class="snap-preview__row">
              <span class="snap-preview__label">名称</span>
              <span class="snap-preview__value">{{ importPreview.meta.label }}</span>
            </div>
            <div class="snap-preview__row">
              <span class="snap-preview__label">来源账号</span>
              <span class="snap-preview__value">{{ importPreview.meta.account ?? '未知' }}</span>
            </div>
            <div class="snap-preview__row">
              <span class="snap-preview__label">项数</span>
              <span class="snap-preview__value">
                游戏设置 {{ importPreview.meta.settings }} 项 · 按键
                {{ importPreview.meta.keybinds }} 项
              </span>
            </div>
            <div class="snap-preview__row">
              <span class="snap-preview__label">大小</span>
              <span class="snap-preview__value">
                {{ Math.max(1, Math.round(importPreview.meta.bytes / 1024)) }} KB
              </span>
            </div>
            <div class="snap-preview__row">
              <span class="snap-preview__label">版本</span>
              <span class="snap-preview__value">
                {{ importPreview.meta.clientVersion ?? '未写入' }}
                <span v-if="importPreview.incompatible" class="snap-preview__warn">
                  （与当前不一致）
                </span>
              </span>
            </div>
            <label class="snap-field">
              <span class="snap-field__label">保存为</span>
              <input v-model="importName" class="snap-input" type="text" />
            </label>
          </div>

          <footer class="snap-modal__foot">
            <button class="snap-ghost" type="button" @click="importOpen = false">取消</button>
            <button
              class="snap-primary"
              type="button"
              :disabled="!importPreview?.token || importing"
              @click="doImport">
              导入
            </button>
          </footer>
        </div>
      </div>
    </Teleport>

    <!-- ===== Panel 6 右：版本不兼容 ===== -->
    <Teleport to="body">
      <div v-if="versionOpen" class="snap-modal" @click.self="versionOpen = false">
        <div class="snap-modal__card snap-modal__card--sm">
          <h3 class="snap-modal__title">这个快照暂时打不开</h3>
          <p class="snap-modal__sub">
            快照来自客户端 {{ importPreview?.fileVersion ?? '未知版本' }}，当前是
            {{ importPreview?.currentVersion ?? '未知版本' }}。继续导入可能会缺项。
          </p>
          <footer class="snap-modal__foot">
            <button class="snap-ghost" type="button" @click="versionOpen = false">查看更新</button>
            <button class="snap-primary" type="button" @click="attemptAnyway">仍要尝试</button>
          </footer>
        </div>
      </div>
    </Teleport>

    <!-- ===== Panel 3 快照详情（设计稿 fAd8B Panel 3） ===== -->
    <Teleport to="body">
      <div v-if="detailId" class="snap-modal" @click.self="closeDetail">
        <div class="snap-dialog">
          <!-- CardHead：bg-elevated + 下边线 + 标题 / 说明 -->
          <header class="snap-dialog__head">
            <span class="snap-dialog__chip">快照详情</span>
            <span class="snap-dialog__flex" />
            <span class="snap-dialog__desc">当前与快照按分组对比，只高亮有差异的项</span>
          </header>

          <div class="snap-dialog__body">
            <!-- Top：名称 / 元信息 + 应用·导出·删除 -->
            <div class="snap-dialog__top">
              <div class="snap-dialog__titles">
                <span class="snap-dialog__name">{{ detailMeta?.label }}</span>
                <span class="snap-dialog__meta">{{ detailMetaText }}</span>
              </div>
              <span class="snap-dialog__flex" />
              <button
                class="snap-btn snap-btn--primary"
                type="button"
                @click="detailMeta && openConfirm(detailMeta)">
                应用
              </button>
              <button
                class="snap-btn"
                type="button"
                @click="detailMeta && openExport(detailMeta.id)">
                <AppIcon name="download" :size="11" />
                <span>导出</span>
              </button>
              <button class="snap-btn" type="button" @click="detailMeta && remove(detailMeta)">
                删除
              </button>
            </div>

            <!-- THead：项目 / 当前（账号） / 快照 -->
            <div class="snap-dialog__thead">
              <span class="snap-dialog__h snap-dialog__h--item">项目</span>
              <span class="snap-dialog__h snap-dialog__h--cur">当前（{{ accountLabel }}）</span>
              <span class="snap-dialog__h snap-dialog__h--snap">快照</span>
            </div>

            <p v-if="!detail" class="snap-dialog__empty">正在比对当前设置…</p>
            <p v-else-if="detail.count === 0" class="snap-dialog__empty">
              当前设置与该快照一致，没有需要高亮的差异。
            </p>
            <template v-else>
              <!-- 重要项：分辨率 / 画质 / 帧率 / 键位 / 界面缩放 / 飘字 / 音量 / 聊天 -->
              <div v-for="row in importantRows" :key="row.key" class="snap-dialog__row">
                <span class="snap-dialog__k">
                  <span class="snap-dialog__dot" />
                  <span class="snap-dialog__label">{{ row.label }}</span>
                </span>
                <span class="snap-dialog__cur">{{ row.from }}</span>
                <span class="snap-dialog__snap">{{ row.to }}</span>
              </div>

              <!-- 其他差异：折叠，按分组 -->
              <template v-if="otherRows.length">
                <button class="snap-dialog__more" type="button" @click="showOthers = !showOthers">
                  {{ showOthers ? '收起其他差异' : `其他 ${otherRows.length} 项差异` }}
                </button>
                <template v-if="showOthers">
                  <template v-for="group in groupedDiff" :key="`o-${group.name}`">
                    <template v-if="group.rows.some((row) => otherRows.includes(row))">
                      <div class="snap-dialog__group">
                        <span class="snap-dialog__group-name">{{ group.name }}</span>
                        <span class="snap-dialog__group-line" />
                      </div>
                      <div
                        v-for="row in group.rows.filter((each) => otherRows.includes(each))"
                        :key="`oo-${row.key}`"
                        class="snap-dialog__row">
                        <span class="snap-dialog__k">
                          <span class="snap-dialog__dot snap-dialog__dot--dim" />
                          <span class="snap-dialog__label">{{ row.label }}</span>
                        </span>
                        <span class="snap-dialog__cur">{{ row.from }}</span>
                        <span class="snap-dialog__snap">{{ row.to }}</span>
                      </div>
                    </template>
                  </template>
                </template>
              </template>
            </template>
          </div>
        </div>
      </div>
    </Teleport>
  </section>
</template>

<style scoped>
.snapshot-card {
  min-width: 0;
}
/* 设计稿 Head：Icon 19×19 + Text(gap 2.2) + 右侧按钮，整行 gap $space-4(11) */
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
  /* 设计稿：副标题 $fs-sm(14) */
  font-size: var(--fs-sm);
  color: var(--text-muted);
}
.snapshot-card__icon {
  flex: none;
  color: var(--accent);
}

/* 按钮基类；头部按钮 36 高（设计稿 SaveBtn），行内按钮按 Btn 的 padding 3.3/8.9 */
.snap-primary,
.snap-ghost {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  min-width: 49px;
  padding: 3px 9px;
  border-radius: 6px;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  cursor: pointer;
}
/* 头部两个按钮（设计稿：高 36 · 圆角 radius-2xl(11) · 左右 padding 10） */
.snapshot-head .snap-primary,
.snapshot-head .snap-ghost {
  height: 36px;
  padding: 0 10px;
  border-radius: 11px;
}
.snap-primary {
  border: none;
  background: var(--accent);
  color: #fff;
}
.snap-primary:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.snap-ghost {
  border: 1px solid var(--border);
  background: var(--bg-elevated);
  color: var(--text-secondary);
}
.snap-ghost:hover {
  border-color: var(--border-strong);
  color: var(--text-primary);
}
.snap-ghost--danger {
  color: var(--loss);
}

/* 表头 / 行 */
.snap-table__head {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 190px 130px 80px;
  /* $space-6 = 18 */
  gap: 18px;
  padding: 3px 0 9px;
  border-bottom: 1px solid var(--border);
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
  /* $space-2 = 6.7 */
  gap: 7px;
  padding: 11px 0;
  border-bottom: 1px solid var(--border);
}
.snap-row__main {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 190px 130px 80px;
  /* $space-6 = 18 */
  gap: 18px;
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
  /* $space-1-5 = 4.4 */
  gap: 4px;
}
.snap-apply {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 49px;
  padding: 3px 9px;
  border: none;
  border-radius: 6px;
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

/* 空态（Panel 4） */
.snap-empty {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 18px 0 4px;
}
.snap-empty__title {
  margin: 0;
  font-family: var(--font-cn);
  font-size: var(--fs-base);
  font-weight: 600;
  color: var(--text-primary);
}
.snap-empty__desc {
  margin: 0;
  max-width: 560px;
  color: var(--text-muted);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  line-height: var(--lh-body, 1.45);
}
.snap-empty__actions {
  display: flex;
  gap: 8px;
  margin-top: 4px;
}

/* ---------- Panel 3 快照详情（设计稿 fAd8B Panel 3） ---------- */
.snap-dialog {
  display: flex;
  flex-direction: column;
  width: 760px;
  max-width: calc(100vw - 48px);
  max-height: calc(100vh - 80px);
  overflow: hidden;
  /* $bg-panel + $radius-2xl2(17.8) + 1.1 描边 */
  background: var(--bg-panel);
  border: 1px solid var(--border);
  border-radius: 18px;
  box-shadow: 0 20px 52px #000000b3;
}
/* CardHead：$bg-elevated + 下边线，padding 12 / 18，gap 11 */
.snap-dialog__head {
  flex: none;
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 12px 18px;
  background: var(--bg-elevated);
  border-bottom: 1px solid var(--border);
}
.snap-dialog__chip {
  padding: 3px 10px;
  border-radius: 7px;
  background: var(--accent-soft);
  color: var(--accent-strong);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
}
.snap-dialog__flex {
  flex: 1;
}
.snap-dialog__desc {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
/* CardBody：padding 18 */
.snap-dialog__body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  padding: 18px;
  scrollbar-width: thin;
  scrollbar-color: var(--text-muted) var(--bg-panel);
}
.snap-dialog__body::-webkit-scrollbar {
  width: 3px;
}
.snap-dialog__body::-webkit-scrollbar-track {
  background: var(--bg-panel);
  border-radius: 2px;
}
.snap-dialog__body::-webkit-scrollbar-thumb {
  background: var(--text-muted);
  border-radius: 2px;
}
/* Top：名称/元信息 + 三个按钮，gap 9，下边线 */
.snap-dialog__top {
  display: flex;
  align-items: center;
  gap: 9px;
  padding-bottom: 9px;
  border-bottom: 1px solid var(--border);
}
.snap-dialog__titles {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.snap-dialog__name {
  font-family: var(--font-cn);
  font-size: var(--fs-sm);
  font-weight: 700;
  color: var(--text-primary);
}
.snap-dialog__meta {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
/* Top 里的按钮：高 30 · 圆角 7 · padding 3/10 */
.snap-btn {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  height: 30px;
  padding: 3px 10px;
  border-radius: 7px;
  border: 1px solid var(--border);
  background: var(--bg-elevated);
  color: var(--text-secondary);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  cursor: pointer;
}
.snap-btn:hover {
  border-color: var(--border-strong);
  color: var(--text-primary);
}
.snap-btn--primary {
  border-color: transparent;
  background: var(--accent);
  color: #fff;
}
/* THead：项目 / 当前 190 / 快照 150，gap 9，padding 7/0 */
.snap-dialog__thead,
.snap-dialog__row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 190px 150px;
  gap: 9px;
  align-items: center;
}
.snap-dialog__thead {
  padding: 7px 0;
}
.snap-dialog__h {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
/* 分组标题：粗体 + 右侧补一条分隔线 */
.snap-dialog__group {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 9px 0 3px;
}
.snap-dialog__group-name {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 700;
  color: var(--text-secondary);
}
.snap-dialog__group-line {
  flex: 1;
  height: 1px;
  background: var(--border);
}
/* 项目行：圆点 + 名称 / 当前（muted）/ 快照（primary semibold） */
.snap-dialog__row {
  padding: 3px 0;
}
.snap-dialog__k {
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
}
.snap-dialog__dot {
  flex: none;
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: var(--accent);
}
.snap-dialog__label {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.snap-dialog__cur {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.snap-dialog__snap {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
/* 「其他 N 项差异」折叠按钮 */
.snap-dialog__more {
  align-self: flex-start;
  margin-top: 10px;
  padding: 4px 10px;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: var(--bg-elevated);
  color: var(--text-secondary);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  cursor: pointer;
}
.snap-dialog__more:hover {
  border-color: var(--border-strong);
  color: var(--text-primary);
}
.snap-dialog__dot--dim {
  background: var(--text-muted);
}
.snap-dialog__empty {
  margin: 12px 0 0;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

/* 结果 / 提示 */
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
  border-top: 1px solid var(--border);
  color: var(--text-muted);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  line-height: var(--lh-body, 1.45);
}

/* ---------- 弹窗 ---------- */
.snap-modal {
  position: fixed;
  inset: 0;
  z-index: 200;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #00000073;
  backdrop-filter: blur(2px);
}
.snap-modal__card {
  width: 520px;
  max-width: calc(100vw - 48px);
  max-height: calc(100vh - 80px);
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 18px 20px;
  border-radius: var(--r-xl);
  background: var(--bg-elevated);
  border: 1px solid var(--border-strong);
  box-shadow: 0 18px 48px #000000a6;
}
.snap-modal__card--sm {
  width: 420px;
}
.snap-modal__head {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.snap-modal__title {
  margin: 0;
  font-family: var(--font-cn);
  font-size: var(--fs-md);
  font-weight: 700;
  color: var(--text-primary);
}
.snap-modal__sub {
  margin: 0;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.snap-modal__warn {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  color: var(--loss);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
}
.snap-modal__note {
  margin: 0;
  padding: 8px 10px;
  border-radius: var(--r-sm);
  background: var(--bg-panel);
  color: var(--text-muted);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  line-height: var(--lh-body, 1.45);
}
.snap-modal__foot {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.snap-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.snap-field__label {
  color: var(--text-muted);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
}
.snap-input {
  height: 34px;
  padding: 0 10px;
  border-radius: var(--r-sm);
  border: 1px solid var(--border);
  background: var(--bg-panel);
  color: var(--text-primary);
  font-family: var(--font-cn);
  font-size: var(--fs-sm);
  outline: none;
}
.snap-input:focus {
  border-color: var(--accent);
}

.snap-scope {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.snap-scope__row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 8px 10px;
  border-radius: var(--r-sm);
  background: var(--bg-panel);
  cursor: pointer;
}
.snap-scope__body {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.snap-scope__name {
  font-family: var(--font-cn);
  font-size: var(--fs-sm);
  font-weight: 600;
  color: var(--text-primary);
}
.snap-scope__desc {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

.snap-summary {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.snap-summary li {
  display: grid;
  grid-template-columns: 96px minmax(0, 1fr);
  gap: 10px;
  align-items: center;
  padding: 6px 10px;
  border-radius: var(--r-sm);
  background: var(--bg-panel);
}
.snap-summary__label {
  color: var(--text-muted);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
}
.snap-summary__value {
  color: var(--text-primary);
  font-family: var(--font-body);
  font-size: var(--fs-xs);
}

.snap-menu {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.snap-menu__item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  height: 34px;
  padding: 0 10px;
  border: none;
  border-radius: var(--r-sm);
  background: transparent;
  color: var(--text-secondary);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  text-align: left;
  cursor: pointer;
}
.snap-menu__item:hover {
  background: var(--bg-hover);
  color: var(--text-primary);
}

.snap-drop {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 22px 16px;
  border-radius: var(--r-md);
  border: 1px dashed var(--border-strong);
  background: var(--bg-panel);
  color: var(--text-muted);
  cursor: pointer;
}
.snap-drop:hover {
  border-color: var(--accent);
  color: var(--text-secondary);
}
.snap-drop__title {
  font-family: var(--font-cn);
  font-size: var(--fs-sm);
  color: var(--text-primary);
}
.snap-drop__sub {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
}

.snap-preview {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.snap-preview__row {
  display: grid;
  grid-template-columns: 88px minmax(0, 1fr);
  gap: 10px;
  align-items: center;
}
.snap-preview__label {
  color: var(--text-muted);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
}
.snap-preview__value {
  color: var(--text-primary);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.snap-preview__warn {
  color: var(--loss);
}
</style>

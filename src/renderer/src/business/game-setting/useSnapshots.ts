/**
 * 游戏设置快照的状态与操作（从 `GameSettingsSnapshotCard.vue` 里抽出来）。
 *
 * 负责：列表 / 保存 / 应用 / 详情比对 / 导入 / 导出 / 弹窗开关，
 * 以及所有 IPC 调用与错误、提示文案。组件只负责渲染。
 */
import { computed, onMounted, ref } from 'vue'
import { gameSetting as api } from '@10coding/kata-game-setting/renderer'
import type {
  ApplyReport,
  DiffSample,
  ExportMode,
  ImportPreview,
  SnapshotMeta,
  SnapshotScope,
  SnapshotStatus
} from './types'

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
export function useSnapshots() {

  /* ---------------- 数据 ---------------- */
  const snapshots = ref<SnapshotMeta[]>([])
  const status = ref<SnapshotStatus | null>(null)
  const loading = ref(false)
  const saving = ref(false)
  const applyingId = ref<string | null>(null)
  const errorText = ref('')
  const toast = ref('')
  const report = ref<ApplyReport | null>(null)

  /* ---------------- 弹窗 ---------------- */
  const saveOpen = ref(false)
  const confirmOpen = ref(false)
  const confirmTarget = ref<SnapshotMeta | null>(null)
  const confirmSummary = ref<{ video: string; keybinds: string; hudAudio: string } | null>(null)
  const detailId = ref<string | null>(null)
  const detail = ref<{ count: number; samples: DiffSample[] } | null>(null)
  const exportOpen = ref(false)
  const exportTargetId = ref<string | null>(null)
  const importOpen = ref(false)
  const importing = ref(false)
  const importFilePath = ref('')
  const importPreview = ref<ImportPreview | null>(null)
  const importName = ref('')
  const versionOpen = ref(false)

  /* ---------------- 派生 ---------------- */
  const canUse = computed(() => Boolean(status.value?.ready))
  const inGame = computed(() => status.value?.phase === 'InProgress')
  const accountLabel = computed(() => {
    const account = status.value?.account
    if (!account?.gameName) return '当前账号'
    return `${account.gameName}#${account.tagLine ?? ''}`
  })
  const detailMeta = computed(
    () => snapshots.value.find((item) => item.id === detailId.value) ?? null
  )

  /* ---------------- 工具 ---------------- */
  /** IPC 只能传结构化可克隆的数据，Vue 的响应式代理必须先拍平成纯对象 */
  function toPlain<T>(value: T): T {
    return JSON.parse(JSON.stringify(value)) as T
  }

  function flash(message: string): void {
    toast.value = message
    setTimeout(() => {
      toast.value = ''
    }, 3200)
  }

  function fail(error: unknown): void {
    errorText.value = error instanceof Error ? error.message : String(error)
  }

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

  /* ---------------- 列表 ---------------- */
  async function refresh(): Promise<void> {
    if (!api) return
    loading.value = true
    try {
      const [list, info] = await Promise.all([api.list(), api.status()])
      snapshots.value = list as SnapshotMeta[]
      status.value = info
    } catch (error) {
      fail(error)
    } finally {
      loading.value = false
    }
  }

  /* ---------------- 保存 ---------------- */
  function openSave(): void {
    if (!canUse.value) {
      errorText.value = '需要先启动英雄联盟客户端'
      return
    }
    const now = new Date()
    const pad = (value: number): string => String(value).padStart(2, '0')
    const account = status.value?.account?.gameName ?? '当前账号'
    saveName.value = `${account} · ${pad(now.getMonth() + 1)}/${pad(now.getDate())} ${pad(
      now.getHours()
    )}:${pad(now.getMinutes())}`
    saveScope.value = { keybinds: true, video: true, hud: true, chat: true }
    errorText.value = ''
    saveOpen.value = true
  }

  const saveName = ref('')
  const saveScope = ref<SnapshotScope>({ keybinds: true, video: true, hud: true, chat: true })

  async function doSave(): Promise<void> {
    if (!api || saving.value) return
    saving.value = true
    errorText.value = ''
    try {
      await api.create({ label: saveName.value, scope: toPlain(saveScope.value) })
      saveOpen.value = false
      await refresh()
    } catch (error) {
      fail(error)
    } finally {
      saving.value = false
    }
  }

  /* ---------------- 应用 ---------------- */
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
      fail(error)
    } finally {
      applyingId.value = null
    }
  }

  /* ---------------- 详情 ---------------- */
  function openDetail(id: string): void {
    if (detailId.value === id) {
      closeDetail()
      return
    }
    detailId.value = id
    detail.value = null
    void loadDetail(id)
  }

  async function loadDetail(id: string): Promise<void> {
    if (!api) return
    try {
      detail.value = await api.preview(id)
    } catch (error) {
      fail(error)
    }
  }

  function closeDetail(): void {
    detailId.value = null
    detail.value = null
  }

  /* ---------------- 导出 ---------------- */
  function openExport(id: string): void {
    exportTargetId.value = id
    exportOpen.value = true
  }

  async function doExport(mode: ExportMode): Promise<void> {
    const id = exportTargetId.value
    if (!api || !id) return
    exportOpen.value = false
    try {
      const result = await api.exportSnapshot(id, mode)
      if (mode === 'file') {
        flash(result.path ? `已导出到 ${result.path}` : '已取消导出')
      } else if (result.text) {
        await api.copy(result.text)
        flash(mode === 'code' ? '分享码已复制到剪贴板' : 'JSON 已复制到剪贴板')
      }
    } catch (error) {
      fail(error)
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
      fail(error)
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
      flash('已导入，需要手动点「应用」才生效')
    } catch (error) {
      fail(error)
    } finally {
      importing.value = false
    }
  }

  function attemptAnyway(): void {
    versionOpen.value = false
    importOpen.value = true
  }

  /* ---------------- 删除 ---------------- */
  async function remove(meta: SnapshotMeta): Promise<void> {
    if (!api) return
    await api.remove(meta.id)
    if (detailId.value === meta.id) closeDetail()
    await refresh()
  }

  onMounted(() => {
    void refresh()
  })

  return {
    // 数据
    snapshots,
    status,
    loading,
    saving,
    applyingId,
    errorText,
    toast,
    report,
    // 派生
    canUse,
    inGame,
    accountLabel,
    detailMeta,
    // 弹窗状态
    saveOpen,
    saveName,
    saveScope,
    confirmOpen,
    confirmTarget,
    confirmSummary,
    detailId,
    detail,
    exportOpen,
    importOpen,
    importing,
    importFilePath,
    importPreview,
    importName,
    versionOpen,
    // 格式化
    formatTime,
    formatSize,
    totalItems,
    // 动作
    refresh,
    openSave,
    doSave,
    openConfirm,
    doApply,
    openDetail,
    closeDetail,
    openExport,
    doExport,
    openImport,
    pickImportFile,
    doImport,
    attemptAnyway,
    remove
  }
}

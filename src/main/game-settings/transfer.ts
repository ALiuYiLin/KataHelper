/**
 * 快照摘要 / 导出 / 导入（含失效检测）。
 *
 * 从 `main/utils/gameSettings.ts` 拆出来的第四层（原「摘要 / 导入导出」区 232 行）。
 * 导出三种形态（设计稿 Panel 5）：写文件 / 复制成代码串 / 原始 JSON；
 * 导入只做「落地 + 校验」，不会自动应用。
 */
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { SNAPSHOT_FORMAT, lcuClient, type SnapshotMeta, type SnapshotPayload } from './base'
import { newId, readSnapshot, snapshotDir, snapshotsRoot } from './snapshot'
import { gameSettingsStatus, normalizeValue } from './apply'

/** 应用确认弹窗的三项摘要（设计稿 Panel 2） */
export interface SnapshotSummary {
  video: string
  keybinds: string
  hudAudio: string
}

const QUALITY_LABELS: Record<string, string> = {
  '1': '很低',
  '2': '低',
  '3': '中',
  '4': '高',
  '5': '极高'
}

export function summarizePayload(payload: SnapshotPayload): SnapshotSummary {
  const general = payload.gameSettings.General ?? {}
  const performance = payload.gameSettings.Performance ?? {}
  const hud = payload.gameSettings.HUD ?? {}
  const volume = payload.gameSettings.Volume ?? {}
  const gameEvents = payload.inputSettings.GameEvents ?? {}

  const width = general.Width ?? '?'
  const height = general.Height ?? '?'
  const quality = QUALITY_LABELS[String(performance.ShadowQuality ?? '')] ?? '—'
  // 帧率：优先具体值，其次档位（`Performance.FrameCapType`）
  const rawFps = performance.FPS ?? payload.gameSettings.Highlights?.VideoFrameRate
  const frameCapType = performance.FrameCapType
  const fpsText = rawFps ? `${rawFps} 帧` : frameCapType ? `上限档 ${frameCapType}` : '—'
  const boundKeys = Object.values(gameEvents).filter(
    (value) => normalizeValue(value) !== '<unbound>'
  ).length

  return {
    video: `${width}×${height} · ${quality} · ${fpsText}`,
    keybinds: `${boundKeys} 项键位`,
    hudAudio: `缩放 ${Math.round(Number(hud.GlobalScale ?? 0) * 100)}% · 主音量 ${Math.round(
      Number(volume.MasterVolume ?? 0) * 100
    )}`
  }
}

export async function snapshotSummary(id: string): Promise<SnapshotSummary> {
  const { payload } = await readSnapshot(id)
  return summarizePayload(payload)
}

/** 导出文件的外层信封（设计稿：格式 v2、版本号写进文件） */
interface SnapshotFile {
  kind: 'kata-snapshot'
  format: number
  meta: SnapshotMeta
  payload: SnapshotPayload
  exportedAt: number
  clientVersion?: string
}

export interface ExportResult {
  mode: 'file' | 'code' | 'json'
  path?: string
  text?: string
}

/** 导出：文件 / 分享码（base64）/ 纯 JSON */
export async function exportSnapshot(
  id: string,
  mode: 'file' | 'code' | 'json'
): Promise<ExportResult> {
  const { meta, payload } = await readSnapshot(id)
  const info = await gameSettingsStatus().catch(() => undefined)
  const file: SnapshotFile = {
    kind: 'kata-snapshot',
    format: SNAPSHOT_FORMAT,
    meta: {
      ...meta,
      clientVersion:
        (meta.clientVersion ?? info?.configDir) ? meta.clientVersion : meta.clientVersion
    },
    payload,
    exportedAt: Date.now(),
    clientVersion: meta.clientVersion
  }
  const text = JSON.stringify(file)

  if (mode === 'code') {
    return { mode, text: Buffer.from(text, 'utf8').toString('base64') }
  }
  if (mode === 'json') {
    return { mode, text: JSON.stringify(file, null, 2) }
  }

  const { dialog } = await import('electron')
  const safeName = meta.label.replace(/[\\/:*?"<>|]/g, '_')
  const result = await dialog.showSaveDialog({
    title: '导出游戏设置快照',
    defaultPath: `${safeName}.kata-snapshot`,
    filters: [{ name: '游戏设置快照', extensions: ['kata-snapshot', 'json'] }]
  })
  if (result.canceled || !result.filePath) return { mode, path: undefined }
  await writeFile(result.filePath, JSON.stringify(file, null, 2), 'utf8')
  return { mode, path: result.filePath }
}

export interface ImportPreview {
  ok: boolean
  incompatible?: boolean
  fileVersion?: string
  currentVersion?: string
  error?: string
  meta?: {
    label: string
    account?: string
    settings: number
    keybinds: number
    bytes: number
    clientVersion?: string
  }
  /** 内部使用：解析后的内容（导入时直接存，避免二次读文件） */
  token?: string
}

const importCache = new Map<string, { meta: SnapshotMeta; payload: SnapshotPayload }>()

function parseSnapshotText(text: string): SnapshotFile {
  let raw = text.trim()
  // 允许直接贴分享码（base64）
  if (!raw.startsWith('{')) {
    raw = Buffer.from(raw, 'base64').toString('utf8')
  }
  const parsed = JSON.parse(raw) as SnapshotFile
  if (parsed?.kind !== 'kata-snapshot' || !parsed.payload) {
    throw new Error('不是有效的快照文件（缺少 kata-snapshot 标识）')
  }
  return parsed
}

/** 读文件或分享码 → 预览（**只入库前的检查，不写任何东西**） */
export async function inspectSnapshotSource(source: {
  filePath?: string
  text?: string
}): Promise<ImportPreview> {
  try {
    const text = source.filePath ? await readFile(source.filePath, 'utf8') : (source.text ?? '')
    const file = parseSnapshotText(text)
    const currentVersion = (await gameSettingsStatus().catch(() => undefined))
      ? await lcuClient()
          .then(({ client }) => client.get('/lol-patch/v1/game-version'))
          .then((response) => (response.status === 200 ? String(response.data) : undefined))
          .catch(() => undefined)
      : undefined
    const fileVersion = file.clientVersion ?? file.meta?.clientVersion
    const incompatible = Boolean(
      fileVersion && currentVersion && fileVersion.split('.')[0] !== currentVersion.split('.')[0]
    )
    const counts = {
      settings: Object.values(file.payload.gameSettings ?? {}).reduce(
        (sum, kv) => sum + Object.keys(kv).length,
        0
      ),
      keybinds: Object.values(file.payload.inputSettings ?? {}).reduce(
        (sum, kv) => sum + Object.keys(kv).length,
        0
      )
    }
    const token = `import-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    importCache.set(token, { meta: file.meta, payload: file.payload })
    return {
      ok: true,
      incompatible,
      fileVersion,
      currentVersion,
      token,
      meta: {
        label: file.meta?.label ?? '导入的快照',
        account: file.meta?.sourceAccount
          ? `${file.meta.sourceAccount.gameName ?? ''}#${file.meta.sourceAccount.tagLine ?? ''}`
          : undefined,
        settings: counts.settings,
        keybinds: counts.keybinds,
        bytes: Buffer.byteLength(text, 'utf8'),
        clientVersion: fileVersion
      }
    }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  }
}

/** 入库（设计稿：导入只入库、不自动应用） */
export async function importSnapshot(input: {
  token: string
  label?: string
}): Promise<SnapshotMeta> {
  const cached = importCache.get(input.token)
  if (!cached) throw new Error('导入内容已过期，请重新选择文件')
  const id = newId()
  const meta: SnapshotMeta = {
    ...cached.meta,
    id,
    format: SNAPSHOT_FORMAT,
    kind: 'manual',
    label: (input.label ?? cached.meta.label ?? '导入的快照').trim(),
    createdAt: Date.now()
  }
  const settingsJson = JSON.stringify(cached.payload, null, 2)
  meta.bytes = Buffer.byteLength(settingsJson, 'utf8')
  meta.counts = {
    gameSettings: Object.values(cached.payload.gameSettings ?? {}).reduce(
      (sum, kv) => sum + Object.keys(kv).length,
      0
    ),
    inputSettings: Object.values(cached.payload.inputSettings ?? {}).reduce(
      (sum, kv) => sum + Object.keys(kv).length,
      0
    ),
    sections:
      Object.keys(cached.payload.gameSettings ?? {}).length +
      Object.keys(cached.payload.inputSettings ?? {}).length
  }
  await mkdir(snapshotsRoot(), { recursive: true })
  const tmp = join(snapshotsRoot(), `.tmp-${id}`)
  await rm(tmp, { recursive: true, force: true })
  await mkdir(tmp, { recursive: true })
  await writeFile(join(tmp, 'meta.json'), JSON.stringify(meta, null, 2), 'utf8')
  await writeFile(join(tmp, 'settings.json'), settingsJson, 'utf8')
  await rename(tmp, snapshotDir(id))
  importCache.delete(input.token)
  return meta
}

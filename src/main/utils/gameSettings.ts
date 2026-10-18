/**
 * 游戏设置快照（IPC 层直接调用这个文件）。
 *
 * 这个文件现在是**门面 + 快照存储**：类型 / 常量 / LCU 客户端 / 目录 / ini 解析
 * 已拆到 `../game-settings/base.ts`，这里把它们重新导出，其余逻辑保持原样。
 */
import { app } from 'electron'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  DEFAULT_SCOPE,
  PERSISTED_SECTIONS_GAME,
  PERSISTED_SECTIONS_INPUT,
  SNAPSHOT_FORMAT,
  countKeys,
  countSections,
  filterByScope,
  lcuClient,
  parseIni,
  pickSections,
  resolveConfigDir,
  type ApplyReport,
  type GameSettingsStatus,
  type SnapshotMeta,
  type SnapshotPayload,
  type SnapshotScope
} from '../game-settings/base'

export {
  DEFAULT_SCOPE,
  SNAPSHOT_FORMAT,
  parseIni,
  resolveConfigDir,
  type ApplyReport,
  type GameSettingsStatus,
  type SnapshotMeta,
  type SnapshotPayload,
  type SnapshotScope
}

/* --------------------------------------------------------------- 存储 */

function snapshotsRoot(): string {
  return join(app.getPath('userData'), 'game-settings')
}

function snapshotDir(id: string): string {
  return join(snapshotsRoot(), id)
}

function newId(): string {
  const now = new Date()
  const pad = (value: number): string => String(value).padStart(2, '0')
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
}

async function sha256(file: string): Promise<string> {
  const buffer = await readFile(file)
  return createHash('sha256').update(buffer).digest('hex')
}

/* ------------------------------------------------------------- 采集 */

export async function createSnapshot(input: {
  label: string
  kind?: 'manual' | 'restore-point'
  scope?: SnapshotScope
}): Promise<SnapshotMeta> {
  const dir = await resolveConfigDir()
  if (!dir) throw new Error('找不到游戏配置目录（game.cfg / input.ini），请确认客户端已安装')

  const gameCfgText = await readFile(join(dir, 'game.cfg'), 'utf8').catch(() => '')
  const inputIniText = await readFile(join(dir, 'input.ini'), 'utf8').catch(() => '')
  const scope = input.scope ?? DEFAULT_SCOPE
  const full: SnapshotPayload = {
    gameSettings: pickSections(parseIni(gameCfgText), PERSISTED_SECTIONS_GAME),
    inputSettings: pickSections(parseIni(inputIniText), PERSISTED_SECTIONS_INPUT)
  }
  const payload = filterByScope(full, scope)

  // 账号 / 版本（拿不到不影响采集）
  let account: SnapshotMeta['sourceAccount']
  let clientVersion: string | undefined
  try {
    const { client } = await lcuClient()
    const me = await client.get('/lol-summoner/v1/current-summoner')
    if (me.status === 200) {
      account = {
        gameName: me.data?.gameName,
        tagLine: me.data?.tagLine,
        puuid: me.data?.puuid,
        summonerLevel: me.data?.summonerLevel
      }
    }
    const version = await client.get('/lol-patch/v1/game-version')
    if (version.status === 200) clientVersion = String(version.data)
  } catch {
    // 客户端没开也能存快照，只是没有账号信息
  }

  const files: SnapshotMeta['files'] = {}
  for (const name of ['game.cfg', 'input.ini']) {
    const full = join(dir, name)
    if (!existsSync(full)) continue
    const info = await stat(full)
    files[name] = { sha256: await sha256(full), size: info.size, mtime: info.mtimeMs }
  }

  const id = newId()
  const settingsJson = JSON.stringify(payload, null, 2)
  const meta: SnapshotMeta = {
    id,
    format: SNAPSHOT_FORMAT,
    label: input.label.trim() || '未命名快照',
    kind: input.kind ?? 'manual',
    createdAt: Date.now(),
    scope,
    bytes: Buffer.byteLength(settingsJson, 'utf8'),
    sourceAccount: account,
    clientVersion,
    counts: {
      gameSettings: Object.values(payload.gameSettings).reduce(
        (sum, kv) => sum + Object.keys(kv).length,
        0
      ),
      inputSettings: Object.values(payload.inputSettings).reduce(
        (sum, kv) => sum + Object.keys(kv).length,
        0
      ),
      sections: countSections(payload)
    },
    files,
    incomplete: countKeys(payload) === 0
  }
  if (meta.incomplete) throw new Error('没有读到任何设置（game.cfg 为空？）')

  // 原子写：先写临时目录再重命名，避免半成品
  await mkdir(snapshotsRoot(), { recursive: true })
  const tmp = join(snapshotsRoot(), `.tmp-${id}`)
  await rm(tmp, { recursive: true, force: true })
  await mkdir(tmp, { recursive: true })
  await writeFile(join(tmp, 'meta.json'), JSON.stringify(meta, null, 2), 'utf8')
  await writeFile(join(tmp, 'settings.json'), settingsJson, 'utf8')
  await rename(tmp, snapshotDir(id))

  // 自动还原点最多保留 5 个
  if (meta.kind === 'restore-point') {
    const all = (await listSnapshots()).filter((each) => each.kind === 'restore-point')
    for (const stale of all.slice(5)) await removeSnapshot(stale.id)
  }
  return meta
}

export async function listSnapshots(): Promise<SnapshotMeta[]> {
  const root = snapshotsRoot()
  if (!existsSync(root)) return []
  const entries = await readdir(root, { withFileTypes: true })
  const metas: SnapshotMeta[] = []
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith('.tmp-')) continue
    const raw = await readFile(join(root, entry.name, 'meta.json'), 'utf8').catch(() => '')
    if (!raw) continue
    try {
      metas.push(JSON.parse(raw) as SnapshotMeta)
    } catch {
      // 坏文件跳过
    }
  }
  return metas.sort((a, b) => b.createdAt - a.createdAt)
}

export async function readSnapshot(
  id: string
): Promise<{ meta: SnapshotMeta; payload: SnapshotPayload }> {
  const dir = snapshotDir(id)
  const [metaRaw, payloadRaw] = await Promise.all([
    readFile(join(dir, 'meta.json'), 'utf8'),
    readFile(join(dir, 'settings.json'), 'utf8')
  ])
  return {
    meta: JSON.parse(metaRaw) as SnapshotMeta,
    payload: JSON.parse(payloadRaw) as SnapshotPayload
  }
}

export async function removeSnapshot(id: string): Promise<void> {
  await rm(snapshotDir(id), { recursive: true, force: true })
}

/* ------------------------------------------------------------- 应用 */

/** 值归一化：`1` vs `1.0000`、`[ ]` / `null` / `<Unbound>`、修饰键空格 */
export function normalizeValue(value: string | null | undefined): string {
  if (value === null || value === undefined) return ''
  const trimmed = value.trim().replace(/\]\s+\[/g, '][')
  if (trimmed === '' || trimmed === '[ ]' || trimmed === 'null' || trimmed === '[<Unbound>]') {
    return '<unbound>'
  }
  const asNumber = Number(trimmed)
  if (Number.isFinite(asNumber) && trimmed !== '') return String(asNumber)
  return trimmed
}

function valuesEqual(a: string | null | undefined, b: string | null | undefined): boolean {
  return normalizeValue(a) === normalizeValue(b)
}

/** 只取出「与现状不同」的键，减少写入量 */
function diffOnly(
  live: Record<string, Record<string, unknown>> | undefined,
  wanted: Record<string, Record<string, string>>
): Record<string, Record<string, string>> {
  const out: Record<string, Record<string, string>> = {}
  for (const [section, kv] of Object.entries(wanted)) {
    for (const [key, value] of Object.entries(kv)) {
      const current = live?.[section]?.[key]
      if (valuesEqual(current == null ? undefined : String(current), value)) continue
      out[section] = out[section] ?? {}
      out[section][key] = value
    }
  }
  return out
}

export async function applySnapshot(
  id: string,
  options: { saveRestorePoint?: boolean } = {}
): Promise<ApplyReport> {
  const started = Date.now()
  const { payload } = await readSnapshot(id)

  const phaseResponse = await (await lcuClient()).client.get('/lol-gameflow/v1/gameflow-phase')
  const phase = phaseResponse.status === 200 ? String(phaseResponse.data) : 'Unknown'
  if (phase === 'InProgress') throw new Error('对局进行中，结束后再应用')

  // 应用前自动留还原点
  if (options.saveRestorePoint !== false) {
    await createSnapshot({ label: '还原点 · 应用前', kind: 'restore-point' }).catch(() => undefined)
  }

  const { client } = await lcuClient()
  const liveGame = await client.get('/lol-game-settings/v1/game-settings')
  const liveInput = await client.get('/lol-game-settings/v1/input-settings')
  const patchGame = diffOnly(
    liveGame.status === 200 ? liveGame.data : undefined,
    payload.gameSettings
  )
  const patchInput = diffOnly(
    liveInput.status === 200 ? liveInput.data : undefined,
    payload.inputSettings
  )

  const changed =
    Object.values(patchGame).reduce((sum, kv) => sum + Object.keys(kv).length, 0) +
    Object.values(patchInput).reduce((sum, kv) => sum + Object.keys(kv).length, 0)

  if (Object.keys(patchGame).length) {
    const response = await client.patch('/lol-game-settings/v1/game-settings', patchGame)
    if (response.status !== 200) throw new Error(`写入游戏设置失败（${response.status}）`)
  }
  if (Object.keys(patchInput).length) {
    const response = await client.patch('/lol-game-settings/v1/input-settings', patchInput)
    if (response.status !== 200) throw new Error(`写入按键设置失败（${response.status}）`)
  }
  // 落盘 + 同步服务端（无改动时客户端不会写盘，这也解释了「没变化就没 mtime」）
  await client.post('/lol-game-settings/v1/save')

  // 回读校验（内存态优先，其次磁盘）
  const afterGame = await client.get('/lol-game-settings/v1/game-settings')
  const afterInput = await client.get('/lol-game-settings/v1/input-settings')
  const rejected: ApplyReport['rejected'] = []
  const liveAfterGame = afterGame.status === 200 ? afterGame.data : {}
  const liveAfterInput = afterInput.status === 200 ? afterInput.data : {}

  for (const [section, kv] of Object.entries(payload.gameSettings)) {
    for (const [key, wanted] of Object.entries(kv)) {
      const got = liveAfterGame?.[section]?.[key]
      if (!valuesEqual(got == null ? undefined : String(got), wanted)) {
        rejected.push({ section, key, wanted, got: got == null ? null : String(got) })
      }
    }
  }
  for (const [section, kv] of Object.entries(payload.inputSettings)) {
    for (const [key, wanted] of Object.entries(kv)) {
      const got = liveAfterInput?.[section]?.[key]
      if (!valuesEqual(got == null ? undefined : String(got), wanted)) {
        rejected.push({ section, key, wanted, got: got == null ? null : String(got) })
      }
    }
  }

  return {
    ok: rejected.length === 0,
    changed,
    rejected,
    verified: {
      gameSettings: rejected.every((each) => !(each.section in payload.gameSettings)),
      inputSettings: rejected.every((each) => !(each.section in payload.inputSettings))
    },
    needsClientRestart: false,
    durationMs: Date.now() - started,
    message: rejected.length
      ? `${rejected.length} 项没能写入（客户端拒绝），其余已生效`
      : '全部写入成功'
  }
}

/* ------------------------------------------------------------- 状态 */

export async function gameSettingsStatus(): Promise<GameSettingsStatus> {
  const configDir = await resolveConfigDir()
  try {
    const { client } = await lcuClient()
    const me = await client.get('/lol-summoner/v1/current-summoner')
    const phase = await client.get('/lol-gameflow/v1/gameflow-phase')
    return {
      ready: true,
      phase: phase.status === 200 ? String(phase.data) : 'Unknown',
      configDir,
      account:
        me.status === 200 ? { gameName: me.data?.gameName, tagLine: me.data?.tagLine } : undefined
    }
  } catch (error) {
    return {
      ready: false,
      phase: 'Unknown',
      configDir,
      error: error instanceof Error ? error.message : String(error)
    }
  }
}

/** 预览差异（不写） */
export async function previewDiff(id: string): Promise<{
  count: number
  samples: Array<{ section: string; key: string; from: string | null; to: string }>
}> {
  const { payload } = await readSnapshot(id)
  const { client } = await lcuClient()
  const liveGame = await client.get('/lol-game-settings/v1/game-settings')
  const liveInput = await client.get('/lol-game-settings/v1/input-settings')
  const samples: Array<{ section: string; key: string; from: string | null; to: string }> = []
  let count = 0
  const collect = (
    live: Record<string, Record<string, unknown>> | undefined,
    wanted: Record<string, Record<string, string>>
  ): void => {
    for (const [section, kv] of Object.entries(wanted)) {
      for (const [key, to] of Object.entries(kv)) {
        const from = live?.[section]?.[key]
        if (valuesEqual(from == null ? undefined : String(from), to)) continue
        count += 1
        if (samples.length < 40) {
          samples.push({ section, key, from: from == null ? null : String(from), to })
        }
      }
    }
  }
  collect(liveGame.status === 200 ? liveGame.data : undefined, payload.gameSettings)
  collect(liveInput.status === 200 ? liveInput.data : undefined, payload.inputSettings)
  return { count, samples }
}

/* -------------------------------------------------- 摘要 / 导入导出 */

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

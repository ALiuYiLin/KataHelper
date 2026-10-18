/**
 * 游戏设置快照的公共层：类型、常量、LCU 客户端、配置文件目录、ini 解析、范围裁剪。
 *
 * 从 `main/utils/gameSettings.ts`（822 行）拆出来的第一层。上层按职责分：
 * - `snapshot.ts` 创建 / 读取 / 列出 / 删除快照
 * - `apply.ts` 应用快照（PATCH + save + 校验）与差异预览
 * - `transfer.ts` 导出 / 导入 / 摘要
 */
import { app } from 'electron'
import axios, { type AxiosInstance } from 'axios'
import https from 'node:https'
import { existsSync } from 'node:fs'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { discoverLcuCredentials } from '../utils/lcu'

/** 快照格式版本（设计稿：单条 60–67 KB、格式 v2、版本号写进文件） */
export const SNAPSHOT_FORMAT = 2

/** 保存时的「包含范围」——设计稿 Panel 1 的四组勾选 */
export interface SnapshotScope {
  /** 按键映射（默认勾选，同一台电脑换号键位必须一致） */
  keybinds: boolean
  /** 视频与画面：分辨率 / 画质 / 帧率上限 */
  video: boolean
  /** HUD 与音频：界面缩放 / 飘字 / 主音量 */
  hud: boolean
  /** 聊天与社交：屏蔽表情 / 队伍频道 */
  chat: boolean
}

export const DEFAULT_SCOPE: SnapshotScope = {
  keybinds: true,
  video: true,
  hud: true,
  chat: true
}

export interface SnapshotMeta {
  id: string
  /** 格式版本（v2 起写入） */
  format?: number
  label: string
  kind: 'manual' | 'restore-point'
  createdAt: number
  /** 保存时勾选的包含范围 */
  scope?: SnapshotScope
  /** 文件字节数（设计稿：单条 60–67 KB） */
  bytes?: number
  sourceAccount?: { gameName?: string; tagLine?: string; puuid?: string; summonerLevel?: number }
  clientVersion?: string
  counts: { gameSettings: number; inputSettings: number; sections: number }
  files?: Record<string, { sha256: string; size: number; mtime: number }>
  /** game.cfg 缺失时（从没进过游戏）只能拿到 LCU 视图，标记为不完整 */
  incomplete?: boolean
}

export interface SnapshotPayload {
  gameSettings: Record<string, Record<string, string>>
  inputSettings: Record<string, Record<string, string>>
}

export interface ApplyReport {
  ok: boolean
  changed: number
  rejected: Array<{ section: string; key: string; wanted: string | null; got: string | null }>
  verified: { gameSettings: boolean; inputSettings: boolean }
  needsClientRestart: boolean
  durationMs: number
  message?: string
}

export interface GameSettingsStatus {
  ready: boolean
  phase: string
  configDir: string | null
  account?: { gameName?: string; tagLine?: string }
  error?: string
}

/* ------------------------------------------------------- 客户端 / 目录 */

const insecureAgent = new https.Agent({ rejectUnauthorized: false })

export async function lcuClient(): Promise<{
  client: AxiosInstance
  creds: { appPort: string; remotingAuthToken: string }
}> {
  const result = await discoverLcuCredentials()
  if (!result.ok || !result.credentials) {
    throw new Error(result.error ?? '找不到客户端凭证，请先启动英雄联盟客户端')
  }
  const { appPort, remotingAuthToken } = result.credentials
  const client = axios.create({
    baseURL: `https://127.0.0.1:${appPort}`,
    auth: { username: 'riot', password: remotingAuthToken },
    httpsAgent: insecureAgent,
    timeout: 15_000,
    validateStatus: () => true
  })
  return { client, creds: { appPort, remotingAuthToken } }
}

/** 配置目录候选：手选路径 > 各盘常见安装位置 > %LOCALAPPDATA%（国际服） */
async function configDirCandidates(): Promise<string[]> {
  const dirs: string[] = []
  const explicit = await readFile(join(app.getPath('userData'), 'lcu-path.json'), 'utf8')
    .then((raw) => (JSON.parse(raw) as { path?: string }).path)
    .catch(() => undefined)
  if (explicit) {
    // 用户选的是安装根目录
    dirs.push(join(explicit, 'Game', 'Config'))
    dirs.push(join(explicit, 'Config'))
  }
  for (const letter of 'CDEFGH') {
    const root = `${letter}:\\`
    if (!existsSync(root)) continue
    dirs.push(join(root, 'Riot Games', 'League of Legends', 'Game', 'Config'))
    dirs.push(join(root, 'Program Files', 'Riot Games', 'League of Legends', 'Game', 'Config'))
    const wegame = join(root, 'WeGameApps')
    if (existsSync(wegame)) {
      const entries = await readdir(wegame, { withFileTypes: true }).catch(() => [])
      for (const entry of entries) {
        if (entry.isDirectory()) dirs.push(join(wegame, entry.name, 'Game', 'Config'))
      }
    }
  }
  if (process.env.LOCALAPPDATA) {
    dirs.push(join(process.env.LOCALAPPDATA, 'Riot Games', 'League of Legends', 'Config'))
  }
  return dirs
}

let cachedConfigDir: string | null = null

export async function resolveConfigDir(): Promise<string | null> {
  if (cachedConfigDir && existsSync(cachedConfigDir)) return cachedConfigDir
  for (const dir of await configDirCandidates()) {
    if (existsSync(join(dir, 'game.cfg')) || existsSync(join(dir, 'input.ini'))) {
      cachedConfigDir = dir
      return dir
    }
  }
  return null
}

/** 手动指定安装目录后要清掉缓存 */
export function resetConfigDirCache(): void {
  cachedConfigDir = null
}

/* ------------------------------------------------------------- ini 解析 */

/** 解析 ini 文本 → { 分区: { 键: 原样字符串 } }。注释（`;`）跳过 */
export function parseIni(text: string): Record<string, Record<string, string>> {
  const out: Record<string, Record<string, string>> = {}
  let section: string | null = null
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith(';') || line.startsWith('#')) continue
    const sectionMatch = /^\[(.+)\]$/.exec(line)
    if (sectionMatch) {
      section = sectionMatch[1].trim()
      out[section] = out[section] ?? {}
      continue
    }
    if (!section) continue
    const pair = /^([^=]+)=(.*)$/.exec(line)
    if (!pair) continue
    out[section][pair[1].trim()] = pair[2].trim()
  }
  return out
}

/* --------------------------------------------------- 范围 / 分区白名单 */

/**
 * PersistedSettings.json 的镜像分区白名单。
 * 拿不到白名单就全量返回（更稳，不要因为少一个文件就什么都不存）。
 */
export const PERSISTED_SECTIONS_GAME = [
  'General',
  'Performance',
  'HUD',
  'TFTHUD',
  'Voice',
  'ItemShop',
  'Volume',
  'FloatingText',
  'LossOfControl',
  'ColorPalette',
  'Chat',
  'TFTChat',
  'Accessibility',
  'Replay'
]

export const PERSISTED_SECTIONS_INPUT = [
  'GameEvents',
  'HUDEvents',
  'Quickbinds',
  'ShopEvents',
  'WASD',
  'PracticeToolEvents'
]

/** 每个「包含范围」覆盖的分区（设计稿四组：按键 / 视频 / HUD 音频 / 聊天） */
export const SCOPE_SECTIONS: Record<keyof SnapshotScope, string[]> = {
  keybinds: ['GameEvents', 'HUDEvents', 'Quickbinds', 'ShopEvents', 'WASD', 'PracticeToolEvents'],
  video: ['General', 'Performance', 'Highlights'],
  hud: [
    'HUD',
    'TFTHUD',
    'FloatingText',
    'LossOfControl',
    'Accessibility',
    'ColorPalette',
    'Replay'
  ],
  chat: ['Chat', 'TFTChat', 'ItemShop']
}

export function pickSections(
  ini: Record<string, Record<string, string>>,
  sections: string[]
): Record<string, Record<string, string>> {
  const out: Record<string, Record<string, string>> = {}
  for (const name of sections) {
    if (ini[name]) out[name] = ini[name]
  }
  return out
}

/** 按勾选的包含范围裁剪（`keybinds` 作用在 input 上，其余作用在 game） */
export function filterByScope(payload: SnapshotPayload, scope: SnapshotScope): SnapshotPayload {
  const gameSections = new Set<string>()
  for (const group of ['video', 'hud', 'chat'] as const) {
    if (scope[group]) for (const name of SCOPE_SECTIONS[group]) gameSections.add(name)
  }
  const gameSettings: Record<string, Record<string, string>> = {}
  for (const [name, kv] of Object.entries(payload.gameSettings)) {
    if (gameSections.has(name)) gameSettings[name] = kv
  }
  const inputSettings: Record<string, Record<string, string>> = {}
  if (scope.keybinds) {
    for (const name of SCOPE_SECTIONS.keybinds) {
      if (payload.inputSettings[name]) inputSettings[name] = payload.inputSettings[name]
    }
  }
  return { gameSettings, inputSettings }
}

export function countKeys(payload: SnapshotPayload): number {
  const count = (bag: Record<string, Record<string, string>>): number =>
    Object.values(bag).reduce((sum, kv) => sum + Object.keys(kv).length, 0)
  return count(payload.gameSettings) + count(payload.inputSettings)
}

export function countSections(payload: SnapshotPayload): number {
  return Object.keys(payload.gameSettings).length + Object.keys(payload.inputSettings).length
}

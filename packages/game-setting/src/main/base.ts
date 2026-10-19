/**
 * 游戏设置快照的公共层：常量、LCU 客户端、配置文件目录、ini 解析、范围裁剪。
 *
 * 这一层**不 import electron**：所有平台能力（userData 路径、LCU 客户端、
 * 文件对话框、剪贴板）都通过 `configureGameSettings()` 由 app 注入，
 * 所以这个包可以脱离 Electron 直接跑单测。
 *
 * 上层按职责分：
 * - `snapshot.ts` 创建 / 读取 / 列出 / 删除快照
 * - `apply.ts` 应用快照（PATCH + save + 校验）与差异预览
 * - `transfer.ts` 导出 / 导入 / 摘要
 */
import type { AxiosInstance } from 'axios'
import { existsSync } from 'node:fs'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'

import type { SnapshotPayload, SnapshotScope } from '../contract.js'

/* ------------------------------------------------------------ 宿主能力 */

/** app 必须注入的平台能力；包里不直接碰 electron */
export interface GameSettingRuntime {
  /** `app.getPath('userData')` */
  userDataPath(): string
  /** 已带 LCU 凭据的 axios 实例（`validateStatus: () => true`，见 app 侧接线） */
  lcu(): Promise<{ client: AxiosInstance }>
  /** 打开「选择快照文件」对话框 */
  pickFile(): Promise<string | null>
  /** 打开「导出到文件」对话框，返回目标路径（取消 → null） */
  saveFile(options: { defaultPath: string }): Promise<string | null>
  /** 写系统剪贴板 */
  copyText(text: string): boolean
}

let runtime: GameSettingRuntime | null = null

export function configureGameSettings(next: GameSettingRuntime): void {
  runtime = next
}

export function deps(): GameSettingRuntime {
  if (!runtime)
    throw new Error('[gameSetting] 未初始化：app 启动时要先调用 configureGameSettings()')
  return runtime
}

/** 快照格式版本（设计稿：单条 60–67 KB、格式 v2、版本号写进文件） */
export const SNAPSHOT_FORMAT = 2

export const DEFAULT_SCOPE: SnapshotScope = {
  keybinds: true,
  video: true,
  hud: true,
  chat: true
}

/* ------------------------------------------------------- 客户端 / 目录 */

/** LCU 客户端（凭据发现 + 自签证书都在 app 侧，这里只转手） */
export async function lcuClient(): Promise<{ client: AxiosInstance }> {
  return deps().lcu()
}

/** 配置目录候选：手选路径 > 各盘常见安装位置 > %LOCALAPPDATA%（国际服） */
async function configDirCandidates(): Promise<string[]> {
  const dirs: string[] = []
  const explicit = await readFile(join(deps().userDataPath(), 'lcu-path.json'), 'utf8')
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

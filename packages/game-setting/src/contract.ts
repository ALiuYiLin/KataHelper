/**
 * 游戏设置快照的契约：命名空间、方法表、参数与返回类型。
 *
 * main / preload / renderer 三边共用这一份，改字段只改这里。
 */

export const NS = 'gameSetting'

/* ------------------------------------------------------------------ 类型 */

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

export interface SnapshotMeta {
  id: string
  /** 格式版本（v2 起写入） */
  format?: number
  label: string
  kind: 'manual' | 'restore-point'
  createdAt: number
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

/** 应用确认弹窗的三项摘要（设计稿 Panel 2） */
export interface SnapshotSummary {
  video: string
  keybinds: string
  hudAudio: string
}

export interface ExportResult {
  mode: ExportMode
  path?: string
  text?: string
}

export type ExportMode = 'file' | 'code' | 'json'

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

export interface DiffSample {
  section: string
  key: string
  from: string | null
  to: string
}

/* -------------------------------------------------------------- 方法表 */

export interface GameSettingContract {
  status(): Promise<GameSettingsStatus>
  list(): Promise<SnapshotMeta[]>
  create(input: { label: string; scope?: SnapshotScope }): Promise<SnapshotMeta>
  read(id: string): Promise<{ meta: SnapshotMeta; payload: SnapshotPayload }>
  remove(id: string): Promise<void>
  preview(id: string): Promise<{ count: number; samples: DiffSample[] }>
  apply(id: string, options?: { saveRestorePoint?: boolean }): Promise<ApplyReport>
  summary(id: string): Promise<SnapshotSummary>
  exportSnapshot(id: string, mode: ExportMode): Promise<ExportResult>
  inspect(source: { filePath?: string; text?: string }): Promise<ImportPreview>
  importSnapshot(input: { token: string; label?: string }): Promise<SnapshotMeta>
  /** 弹系统文件选择框，返回路径（取消 → null） */
  pickFile(): Promise<string | null>
  copy(text: string): Promise<boolean>
}

export const METHODS = [
  'status',
  'list',
  'create',
  'read',
  'remove',
  'preview',
  'apply',
  'summary',
  'exportSnapshot',
  'inspect',
  'importSnapshot',
  'pickFile',
  'copy'
] as const

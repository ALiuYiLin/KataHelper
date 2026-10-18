/**
 * 游戏设置快照的**门面**：`main/index.ts` 的 13 个 IPC handler 都从这里取，
 * 具体实现按职责拆在 `src/main/game-settings/`：
 *
 * - `base.ts`      类型 / 常量 / LCU 客户端 / 配置目录 / ini 解析 / 范围裁剪
 * - `snapshot.ts`  创建 / 列出 / 读取 / 删除
 * - `apply.ts`     应用（PATCH + save + 回读校验）/ 状态 / 差异预览
 * - `transfer.ts`  摘要 / 导出 / 导入 / 失效检测
 *
 * 保留这个文件是为了**不改变 IPC 层的导入路径**（一层薄门面，零逻辑）。
 */

// ---------------------------------------------------------------- 类型 / 常量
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
} from '../game-settings/base'

// -------------------------------------------------------------------- 快照存储
export {
  createSnapshot,
  listSnapshots,
  readSnapshot,
  removeSnapshot
} from '../game-settings/snapshot'

// ------------------------------------------------------------------ 应用 / 状态
export {
  applySnapshot,
  gameSettingsStatus,
  normalizeValue,
  previewDiff
} from '../game-settings/apply'

// -------------------------------------------------------------- 摘要 / 导入导出
export {
  exportSnapshot,
  importSnapshot,
  inspectSnapshotSource,
  snapshotSummary,
  summarizePayload,
  type ExportResult,
  type ImportPreview,
  type SnapshotSummary
} from '../game-settings/transfer'

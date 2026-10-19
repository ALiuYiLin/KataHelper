/**
 * 对局记录过滤：训练模式 / 新手教程这类「不算战绩」的对局要从列表里剔除。
 *
 * 实测 LCU `match-history` 里训练模式（Practice Tool）的形状：
 *
 * ```
 * { queueId: 3140, gameMode: 'PRACTICETOOL', gameType: 'CUSTOM_GAME', mapId: 11 }
 * ```
 *
 * 所以判定**不能只看 queueId**（每个大区/版本的特训队列 id 可能不同），
 * 用 `gameMode` / `gameType` 做主判据，queueId 只作为兜底。
 */

/** 这些 gameMode 属于「训练/教程」，不是正式对局 */
const NON_RECORD_MODES = new Set(['PRACTICETOOL', 'TUTORIAL', 'TUTORIAL_MODULE_1', 'TUTORIAL_MODULE_2', 'TUTORIAL_MODULE_3'])

/** 这些 gameType 同理（LCU 里教程局是 TUTORIAL_GAME） */
const NON_RECORD_TYPES = new Set(['TUTORIAL_GAME'])

/** 已知的训练模式 / 教程队列 id（兜底，主判据还是 gameMode） */
const NON_RECORD_QUEUES = new Set([3140, 311, 312, 200, 201, 202])

export interface RecordFilterableGame {
  queueId?: number
  gameMode?: string
  gameType?: string
  [key: string]: unknown
}

/** true = 这一局不该出现在「对局记录」里（训练模式 / 教程） */
export function isNonRecordGame(game: RecordFilterableGame | object | null | undefined): boolean {
  if (!game) return false
  const record = game as RecordFilterableGame
  const mode = String(record.gameMode ?? '').toUpperCase()
  if (mode && NON_RECORD_MODES.has(mode)) return true
  const type = String(record.gameType ?? '').toUpperCase()
  if (type && NON_RECORD_TYPES.has(type)) return true
  if (record.queueId && NON_RECORD_QUEUES.has(Number(record.queueId))) return true
  return false
}

/** 过滤掉训练模式 / 教程局，保持原顺序 */
export function filterRecordGames<T extends object>(games: T[]): T[] {
  return games.filter((game) => !isNonRecordGame(game))
}

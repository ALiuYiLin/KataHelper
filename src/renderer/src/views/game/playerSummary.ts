/**
 * 玩家「近期表现」汇总的门面（保持原有导入路径不变）。
 *
 * 类型与口径工具在 `@renderer/common/metrics`，汇总逻辑在 `./summarizePlayer`。
 */
export type { ChampionUsage, PlayerSummary, RecentMatch } from '@renderer/common/metrics'
export { summarizePlayer } from './summarizePlayer'

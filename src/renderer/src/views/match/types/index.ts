/**
 * 对局详情类型的统一出口。
 *
 * 拆分前是 `views/match/types.ts`（307 行）；对外仍用 `./types` / `@renderer/views/match/types`
 * 导入，所以调用方一行都不用改。
 */
export * from './timeline'
export * from './scoreboard'
export * from './summary'
export * from './builds'
export * from './replay'

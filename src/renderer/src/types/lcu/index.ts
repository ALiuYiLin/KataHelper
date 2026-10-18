/**
 * LCU 类型的统一出口。
 *
 * 拆分前是 `types/lcu.ts`（398 行）；对外仍然用 `@renderer/types/lcu` 导入，
 * 所以调用方一行都不用改。
 */
export * from './chat'
export * from './ranked'
export * from './champion'
export * from './champSelect'
export * from './lobby'
export * from './summoner'

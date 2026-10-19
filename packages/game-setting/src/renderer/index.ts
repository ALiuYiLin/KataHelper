import { createClient } from '@10coding/kata-core/renderer'

import { NS, type GameSettingContract } from '../contract.js'

export type * from '../contract.js'

/**
 * ```ts
 * import { gameSetting } from '@10coding/kata-game-setting/renderer'
 * const list = await gameSetting.list()
 * ```
 */
export const gameSetting = createClient<GameSettingContract>(NS)

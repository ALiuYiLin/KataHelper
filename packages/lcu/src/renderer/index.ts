import { createClient } from '@10coding/kata-core/renderer'

import { NS, type LcuContract } from '../contract.js'

export type * from '../contract.js'

/**
 * ```ts
 * import { lcu } from '@10coding/kata-lcu/renderer'
 * const { status, data } = await lcu.gameflow()
 * ```
 */
export const lcu = createClient<LcuContract>(NS)

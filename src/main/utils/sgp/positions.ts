/**
 * 用**移植过来的端点类**取「每局 10 人的分路」。
 *
 * 为什么单独一个函数：列表页只需要 `teamPosition`，把整个 SUMMARY（几十 KB）
 * 传回渲染层没必要。这里在主进程解析完只回一张小表。
 *
 * 数据来源：SGP SUMMARY 的 `participants[].teamPosition`（TOP/JUNGLE/MIDDLE/BOTTOM/UTILITY），
 * LCU 的 `timeline.lane` 实测是 `NONE`/错值，不可用。
 */
import { createSgpClient, type SgpClientOptions } from './client'

export interface SgpPositionEntry {
  participantId: number
  teamPosition: string
  individualPosition?: string
}

export interface SgpTeamPositionsResult {
  positions: SgpPositionEntry[]
  error?: string
}

/** SUMMARY 里我们需要的部分（用移植类型的最小切片，避免整包透传） */
interface SummaryPayload {
  json?: {
    participants?: {
      participantId: number
      teamPosition?: string
      individualPosition?: string
    }[]
  }
}

export async function fetchTeamPositions(
  gameId: number,
  options: SgpClientOptions
): Promise<SgpTeamPositionsResult> {
  try {
    const { api } = createSgpClient(options)
    const response = await api.matchHistoryQuery.getGameSummaryByGameId(gameId)
    const payload = (response.data as SummaryPayload | undefined)?.json
    const participants = payload?.participants ?? []
    return {
      positions: participants.map((part) => ({
        participantId: Number(part.participantId),
        teamPosition: String(part.teamPosition ?? ''),
        individualPosition: part.individualPosition
      }))
    }
  } catch (error) {
    return { positions: [], error: error instanceof Error ? error.message : String(error) }
  }
}

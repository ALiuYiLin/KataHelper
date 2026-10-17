import type { Game, Participant, ParticipantIdentity, Stat, Team } from '@renderer/types/match'
import type { SgpGameSummary } from '@renderer/types/sgp'

/**
 * SGP 的一局 → 本项目内部用的 `Game` 形状（和 LCU `games/{gameId}` 对齐）。
 *
 * 为什么要这层：战绩页的行、标签、筛选全部按 LCU 的 `Game` 写好了，
 * 而「采集模式」要一次扫几百场（SGP 一次能拿 100 场，LCU 一页只有 20 场），
 * 所以把 SGP 的 SUMMARY 摊成同一个形状，页面代码就不用分两套。
 *
 * 结构差异（实测）：
 * - LCU：统计在 `participants[].stats`，身份在 `participantIdentities[].player`
 * - SGP：统计**直接挂在 participant 顶层**（156 个字段），身份在同一对象里的
 *   `puuid` / `riotIdGameName` / `riotIdTagline`
 * - SGP 的 `teams[].objectives` 是嵌套对象（`tower.kills`），LCU 是平铺的 `towerKills`
 */

type SgpParticipant = Record<string, unknown>

function num(value: unknown, fallback = 0): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

function str(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback
}

/** SGP participant → LCU participant（`stats` 就是它自己那 156 个字段） */
function toParticipant(source: SgpParticipant): Participant {
  const teamPosition = str(source.teamPosition)
  return {
    participantId: num(source.participantId),
    championId: num(source.championId),
    teamId: num(source.teamId),
    spell1Id: num(source.spell1Id),
    spell2Id: num(source.spell2Id),
    // 玩法上我们的代码只读 stats.*，SGP 没有这一层，所以原样塞进去
    stats: { ...source, win: Boolean(source.win) } as unknown as Stat,
    timeline: { lane: teamPosition, role: '' }
  } as Participant
}

function toIdentity(source: SgpParticipant): ParticipantIdentity {
  const gameName = str(source.riotIdGameName)
  return {
    participantId: num(source.participantId),
    player: {
      puuid: str(source.puuid),
      gameName,
      tagLine: str(source.riotIdTagline),
      summonerName: gameName,
      summonerId: num(source.summonerId),
      accountId: num(source.accountId),
      profileIcon: num(source.profileIcon)
    }
  } as ParticipantIdentity
}

/** SGP 的 `objectives` 是嵌套的，摊成 LCU 那套平铺字段 */
function toTeam(source: Record<string, unknown>): Team {
  const objectives = (source.objectives ?? {}) as Record<
    string,
    { kills?: number; first?: boolean }
  >
  const kills = (key: string): number => num(objectives[key]?.kills)
  const first = (key: string): boolean => Boolean(objectives[key]?.first)
  return {
    teamId: num(source.teamId),
    // LCU 这边是字符串 "Win" / "Fail"
    win: source.win ? 'Win' : 'Fail',
    bans: (source.bans ?? []) as Team['bans'],
    towerKills: kills('tower'),
    inhibitorKills: kills('inhibitor'),
    baronKills: kills('baron'),
    dragonKills: kills('dragon'),
    hordeKills: kills('horde'),
    riftHeraldKills: kills('riftHerald'),
    vilemawKills: kills('atakhan'),
    dominionVictoryScore: 0,
    firstBlood: first('champion'),
    firstTower: first('tower'),
    firstInhibitor: first('inhibitor'),
    firstBaron: first('baron'),
    firstDargon: first('dragon')
  } as Team
}

export function sgpGameToLcu(summary: SgpGameSummary): Game {
  const json = summary.json as unknown as {
    gameId: number
    queueId: number
    gameCreation: number
    gameDuration: number
    gameVersion: string
    gameMode?: string
    gameType?: string
    platformId?: string
    mapId?: number
    participants: SgpParticipant[]
    teams: Record<string, unknown>[]
  }
  const participants = json.participants ?? []
  return {
    gameId: json.gameId,
    queueId: json.queueId,
    gameCreation: json.gameCreation,
    gameCreationDate: new Date(json.gameCreation).toISOString(),
    gameDuration: json.gameDuration,
    gameVersion: json.gameVersion,
    gameMode: json.gameMode ?? '',
    gameType: json.gameType ?? '',
    mapId: num(json.mapId, 11),
    platformId: json.platformId ?? summary.metadata?.match_id?.split('_')[0] ?? '',
    participants: participants.map(toParticipant),
    participantIdentities: participants.map(toIdentity),
    teams: (json.teams ?? []).map(toTeam)
  } as Game
}

/** 把 SGP 的 `games[]` 整页转过来，顺便过滤掉解析不出来的 */
export function sgpGamesToLcu(games: SgpGameSummary[]): Game[] {
  const result: Game[] = []
  for (const game of games) {
    try {
      const mapped = sgpGameToLcu(game)
      if (mapped.gameId) result.push(mapped)
    } catch {
      // 单局解析失败不影响整页
    }
  }
  return result
}

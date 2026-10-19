/**
 * SGP 的列表数据 → LCU 形状（`Game`）。
 *
 * 为什么做这层适配：整个战绩页（行构建、标签、统计）都按 LCU 的
 * `Game / Participant / stats(118 字段)` 写的。SGP 的 summary participant 是
 * **平铺 171 个字段**（kills / totalDamageDealtToChampions / item0..6 / perks…），
 * 只要映射成同一形状，上层一行都不用改。
 *
 * 关键收益：SGP 的列表**一局自带 10 人完整 stats**，不需要再逐局请求详情
 * （LCU 列表只回我自己一个 participant，这是首屏慢的根因）。
 */
import type { Game, Participant, ParticipantIdentity } from '@renderer/types/match'

/** SGP summary 里我们用得到的部分（其余字段忽略） */
export interface SgpSummaryParticipant {
  participantId?: number
  championId?: number
  teamId?: number
  spell1Id?: number
  spell2Id?: number
  puuid?: string
  summonerId?: number
  summonerName?: string
  riotIdGameName?: string
  riotIdTagline?: string
  profileIcon?: number
  summonerLevel?: number
  teamPosition?: string
  individualPosition?: string
  lane?: string
  role?: string
  win?: boolean
  kills?: number
  deaths?: number
  assists?: number
  doubleKills?: number
  tripleKills?: number
  quadraKills?: number
  pentaKills?: number
  totalMinionsKilled?: number
  neutralMinionsKilled?: number
  totalDamageDealtToChampions?: number
  goldEarned?: number
  champLevel?: number
  visionScore?: number
  totalDamageTaken?: number
  perks?: {
    styles?: { style?: number; selections?: { perk?: number }[]; description?: string }[]
  }
  [key: string]: unknown
}

export interface SgpSummaryJson {
  gameId?: number
  gameCreation?: number
  gameDuration?: number
  gameMode?: string
  gameType?: string
  gameVersion?: string
  mapId?: number
  platformId?: string
  queueId?: number
  seasonId?: number
  endOfGameResult?: string
  participants?: SgpSummaryParticipant[]
  teams?: Game['teams']
}

/** SGP 的 perks.styles 里，styles[0] 是主系，其 selections[0] 是基石符文 */
function perkIds(participant: SgpSummaryParticipant): {
  perk0: number
  perkPrimaryStyle: number
  perkSubStyle: number
} {
  const styles = participant.perks?.styles ?? []
  return {
    perk0: Number(styles[0]?.selections?.[0]?.perk ?? 0),
    perkPrimaryStyle: Number(styles[0]?.style ?? 0),
    perkSubStyle: Number(styles[1]?.style ?? 0)
  }
}

/** SGP participant → LCU participant（stats 只补上层真正读的字段 + 常用字段） */
function toParticipant(participant: SgpSummaryParticipant): Participant {
  const { perk0, perkPrimaryStyle, perkSubStyle } = perkIds(participant)
  return {
    championId: Number(participant.championId ?? 0),
    participantId: Number(participant.participantId ?? 0),
    spell1Id: Number(participant.spell1Id ?? 0),
    spell2Id: Number(participant.spell2Id ?? 0),
    teamId: Number(participant.teamId ?? 0),
    highestAchievedSeasonTier: '',
    timeline: {
      participantId: Number(participant.participantId ?? 0),
      // LCU 的 lane 常是 NONE；SGP 有 teamPosition / individualPosition，优先用它
      lane: String(participant.teamPosition || participant.individualPosition || participant.lane || ''),
      role: String(participant.role ?? ''),
      // SGP 的 summary 不带 per-minute deltas（只有明细/帧里有），这里给空对象
      creepsPerMinDeltas: {},
      csDiffPerMinDeltas: {},
      xpDiffPerMinDeltas: {},
      damageTakenDiffPerMinDeltas: {},
      damageTakenPerMinDeltas: {},
      goldPerMinDeltas: {},
      xpPerMinDeltas: {}
    },
    stats: {
      win: Boolean(participant.win),
      kills: Number(participant.kills ?? 0),
      deaths: Number(participant.deaths ?? 0),
      assists: Number(participant.assists ?? 0),
      doubleKills: Number(participant.doubleKills ?? 0),
      tripleKills: Number(participant.tripleKills ?? 0),
      quadraKills: Number(participant.quadraKills ?? 0),
      pentaKills: Number(participant.pentaKills ?? 0),
      totalMinionsKilled: Number(participant.totalMinionsKilled ?? 0),
      neutralMinionsKilled: Number(participant.neutralMinionsKilled ?? 0),
      totalDamageDealtToChampions: Number(participant.totalDamageDealtToChampions ?? 0),
      totalDamageTaken: Number(participant.totalDamageTaken ?? 0),
      goldEarned: Number(participant.goldEarned ?? 0),
      champLevel: Number(participant.champLevel ?? 0),
      visionScore: Number(participant.visionScore ?? 0),
      item0: Number(participant.item0 ?? 0),
      item1: Number(participant.item1 ?? 0),
      item2: Number(participant.item2 ?? 0),
      item3: Number(participant.item3 ?? 0),
      item4: Number(participant.item4 ?? 0),
      item5: Number(participant.item5 ?? 0),
      item6: Number(participant.item6 ?? 0),
      perk0,
      perkPrimaryStyle,
      perkSubStyle
    } as Participant['stats']
  }
}

function toIdentity(participant: SgpSummaryParticipant): ParticipantIdentity {
  return {
    participantId: Number(participant.participantId ?? 0),
    player: {
      puuid: String(participant.puuid ?? ''),
      gameName: String(participant.riotIdGameName ?? participant.summonerName ?? ''),
      tagLine: String(participant.riotIdTagline ?? ''),
      summonerName: String(participant.summonerName ?? ''),
      summonerId: Number(participant.summonerId ?? 0),
      profileIcon: Number(participant.profileIcon ?? 0),
      summonerLevel: Number(participant.summonerLevel ?? 0)
    }
  } as unknown as ParticipantIdentity
}

/** 把 SGP 的一局 summary 映射成 LCU 的 `Game`（字段名对齐，语义保持不变） */
export function sgpJsonToLcuGame(json: SgpSummaryJson): Game {
  const participants = json.participants ?? []
  return {
    endOfGameResult: String(json.endOfGameResult ?? ''),
    gameCreation: Number(json.gameCreation ?? 0),
    gameCreationDate: json.gameCreation ? new Date(Number(json.gameCreation)).toISOString() : '',
    gameDuration: Number(json.gameDuration ?? 0),
    gameId: Number(json.gameId ?? 0),
    gameMode: String(json.gameMode ?? ''),
    gameModeMutators: [],
    gameType: String(json.gameType ?? ''),
    gameVersion: String(json.gameVersion ?? ''),
    mapId: Number(json.mapId ?? 0),
    participantIdentities: participants.map(toIdentity),
    participants: participants.map(toParticipant),
    platformId: String(json.platformId ?? ''),
    queueId: Number(json.queueId ?? 0),
    seasonId: Number(json.seasonId ?? 0),
    teams: (json.teams ?? []) as Game['teams']
  }
}

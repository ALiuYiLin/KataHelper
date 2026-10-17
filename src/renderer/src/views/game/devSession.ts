import type { Game, Participant } from '@renderer/types/match'
import type { ChampSelectPlayer, ChampSelectSession } from '@renderer/types/lcu'

/**
 * 用**一局已完成的对局**造一个选人会话，专门给 DEV 预览用。
 *
 * 为什么需要它：`对局助手` 只在选人阶段有数据，而排队不是随时能做。
 * 把对局记录的 10 个人当成「正在选人」喂给真实页面，就能在没有任何对局的情况下
 * 逐屏核对设计稿（真实玩家、真实段位、真实近期战绩，只是「选人」这个上下文是造的）。
 *
 * 注意：**只在 `KATA_DEV_PREVIEW=1` 时可用**，见 `views/game/index.vue` 的 devPreview 分支。
 */

/** LCU 对局里的 timeline.lane/role → 选人里的 assignedPosition 叫法 */
export function positionOfParticipant(participant: Participant): string {
  const lane = String(participant.timeline?.lane ?? '').toUpperCase()
  const role = String(participant.timeline?.role ?? '').toUpperCase()
  if (lane === 'BOTTOM' || lane === 'BOT') return role === 'DUO_SUPPORT' ? 'UTILITY' : 'BOTTOM'
  if (lane === 'MIDDLE' || lane === 'MID') return 'MIDDLE'
  if (lane === 'TOP') return 'TOP'
  if (lane === 'JUNGLE') return 'JUNGLE'
  return 'FILL'
}

function toPlayer(
  participant: Participant,
  identity:
    { summonerId?: number; puuid?: string; gameName?: string; tagLine?: string } | undefined,
  cellId: number
): ChampSelectPlayer {
  return {
    cellId,
    championId: Number(participant.championId ?? 0),
    championPickIntent: 0,
    assignedPosition: positionOfParticipant(participant),
    puuid: identity?.puuid ?? '',
    summonerId: Number(identity?.summonerId ?? 0),
    spell1Id: Number(participant.spell1Id ?? 0),
    spell2Id: Number(participant.spell2Id ?? 0),
    gameName: identity?.gameName ?? '',
    tagLine: identity?.tagLine ?? ''
  }
}

/** 100 = 蓝色方，200 = 红色方（LCU 的 teamId 约定） */
export function devSessionFromGame(game: Game, myPuuid: string): ChampSelectSession {
  const participants = game.participants ?? []
  const identities = game.participantIdentities ?? []

  const rows = participants.map((participant) => {
    const identity = identities.find(
      (item) => item.participantId === participant.participantId
    )?.player
    return { participant, identity }
  })

  const blue = rows.filter((row) => Number(row.participant.teamId) === 100)
  const red = rows.filter((row) => Number(row.participant.teamId) === 200)

  /*
   * 我在哪一方：按 puuid 找。
   * 注意 cellId 必须**重新编号**：选人会话里「我方」永远是 0..4、「对方」永远是 5..9，
   * 而 contextBridge 里的 `isMe` 判定就是 `cellId === localPlayerCellId`。
   * 不重编的话，我方被换到红色方之后，指向 4 号格子会落到对面第 5 个人身上（实测踩过）。
   */
  const myBlueIndex = blue.findIndex((row) => row.identity?.puuid === myPuuid)
  const iAmBlue = myBlueIndex >= 0
  const mySide = iAmBlue ? blue : red
  const otherSide = iAmBlue ? red : blue
  const myIndex = iAmBlue ? myBlueIndex : mySide.findIndex((row) => row.identity?.puuid === myPuuid)

  const myTeam = mySide.map((row, index) => toPlayer(row.participant, row.identity, index))
  const theirTeam = otherSide.map((row, index) =>
    toPlayer(row.participant, row.identity, index + 5)
  )

  const localPlayerCellId = myIndex >= 0 ? myIndex : 0

  // 我的分路 → 造一个「正在选人」的计时器，让四步条与计时器有真实数据
  const me = myTeam.find((player) => player.cellId === localPlayerCellId)

  return {
    // myTeam 永远是「我这一方」，theirTeam 是另一方（cellId 已重编号）
    myTeam,
    theirTeam,
    localPlayerCellId,
    queueId: Number(game.queueId ?? 0),
    gameId: Number(game.gameId ?? 0),
    isCustomGame: false,
    bans: {
      // 对局记录里带 bans（teams[].bans），直接搬过来
      myTeamBans:
        (game.teams ?? [])
          .find((team) => Number(team.teamId) === (iAmBlue ? 100 : 200))
          ?.bans?.map((ban) => Number(ban.championId ?? 0))
          .filter((id) => id > 0) ?? [],
      theirTeamBans:
        (game.teams ?? [])
          .find((team) => Number(team.teamId) === (iAmBlue ? 200 : 100))
          ?.bans?.map((ban) => Number(ban.championId ?? 0))
          .filter((id) => id > 0) ?? [],
      numBans: 10
    },
    // 选区阶段：四步条停在第 2 步（选用英雄），计时器给 18 秒
    timer: {
      phase: me ? 'BAN_PICK' : 'PLANNING',
      adjustedTimeLeftInPhase: 18000,
      totalTimeInPhase: 30000,
      isInfinite: false,
      internalNowInEpochMs: Date.now()
    },
    // 空动作矩阵：页面用 actions 推导选人顺序，没有就退回 cellId 顺序
    actions: [],
    tradesState: null,
    pickOrderSwaps: [],
    positionSwaps: []
  }
}

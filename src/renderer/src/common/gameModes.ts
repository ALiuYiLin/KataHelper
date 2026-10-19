/**
 * 对局模式（GameMode）层：把「这个模式是什么、怎么显示」从 queueId 里拆出来。
 *
 * 设计参考 `docs/game-mode-reference.md`（Akari 的做法）：
 * **gameMode 主判 + gameType 辅判 + isPveQueue(queueId) 兜底**，不要只信 queueId
 * —— 同一个 `CLASSIC` 可能是 420/430/440，同一张图不同玩法靠 `gameMode` 区分。
 *
 * 为什么需要它：我们原来的 `queues.ts` 只有 queueId → 中文名，
 * 遇到没收录的队列（符文大乱斗 2400、神木之门 2300、末日人机 42xx…）只能显示「未知模式」。
 */

export type GameModeKind =
  | 'classic'
  | 'aram'
  | 'cherry'
  | 'kiwi'
  | 'swarm'
  | 'brawl'
  | 'pve'
  | 'other'

export interface GameModeMeta {
  /** 模式大类 */
  kind: GameModeKind
  /** 中文显示名（队列名拿不到时的兜底，也是筛选器里的分组名） */
  label: string
  /** 是否两队对抗（斗魂是名次制，不是两队） */
  twoTeam: boolean
  /** 是否用「强化符文（augment）」替代双招/符文位：斗魂、符文大乱斗 */
  usesAugments: boolean
  /** 是否显示补刀：只有经典模式 */
  showsCs: boolean
  /** 是否算进「对局记录」：训练 / 教程 / PvE 不算 */
  countsAsRecord: boolean
  /** 是否 PvE（人机、末日人机、无尽狂潮这类） */
  pve: boolean
}

/** `gameMode` 字面量 → 元信息（`gameMode` 是 LCU/SGP 都给的字段，最可靠） */
const MODE_META: Record<string, Omit<GameModeMeta, 'pve'>> = {
  CLASSIC: { kind: 'classic', label: '经典模式', twoTeam: true, usesAugments: false, showsCs: true, countsAsRecord: true },
  ARAM: { kind: 'aram', label: '极地大乱斗', twoTeam: true, usesAugments: false, showsCs: false, countsAsRecord: true },
  KIWI: { kind: 'kiwi', label: '符文大乱斗', twoTeam: true, usesAugments: true, showsCs: false, countsAsRecord: true },
  CHERRY: { kind: 'cherry', label: '斗魂竞技场', twoTeam: false, usesAugments: true, showsCs: false, countsAsRecord: true },
  URF: { kind: 'other', label: '无限火力', twoTeam: true, usesAugments: false, showsCs: true, countsAsRecord: true },
  SNOWURF: { kind: 'other', label: '无限乱斗', twoTeam: true, usesAugments: false, showsCs: true, countsAsRecord: true },
  ARSR: { kind: 'aram', label: '随机单中', twoTeam: true, usesAugments: false, showsCs: false, countsAsRecord: true },
  ULTBOOK: { kind: 'other', label: '终极魔典', twoTeam: true, usesAugments: false, showsCs: true, countsAsRecord: true },
  ONEFORALL: { kind: 'other', label: '克隆大作战', twoTeam: true, usesAugments: false, showsCs: true, countsAsRecord: true },
  NEXUSBLITZ: { kind: 'other', label: '极限闪击', twoTeam: true, usesAugments: false, showsCs: true, countsAsRecord: true },
  BRAWL: { kind: 'brawl', label: '神木之门', twoTeam: true, usesAugments: false, showsCs: false, countsAsRecord: true },
  SWIFTPLAY: { kind: 'classic', label: '快速模式', twoTeam: true, usesAugments: false, showsCs: true, countsAsRecord: true },
  RUBY: { kind: 'pve', label: '末日人机', twoTeam: true, usesAugments: false, showsCs: false, countsAsRecord: false },
  RUBY_TRIAL_1: { kind: 'pve', label: '末日人机试炼 1', twoTeam: true, usesAugments: false, showsCs: false, countsAsRecord: false },
  RUBY_TRIAL_2: { kind: 'pve', label: '末日人机试炼 2', twoTeam: true, usesAugments: false, showsCs: false, countsAsRecord: false },
  RUBY_TRIAL_3: { kind: 'pve', label: '末日人机试炼 3', twoTeam: true, usesAugments: false, showsCs: false, countsAsRecord: false },
  DOOMBOTSTEEMO: { kind: 'pve', label: '末日人机', twoTeam: true, usesAugments: false, showsCs: false, countsAsRecord: false },
  STRAWBERRY: { kind: 'swarm', label: '无尽狂潮', twoTeam: false, usesAugments: false, showsCs: false, countsAsRecord: false },
  PRACTICETOOL: { kind: 'pve', label: '训练模式', twoTeam: true, usesAugments: false, showsCs: false, countsAsRecord: false },
  TUTORIAL: { kind: 'pve', label: '新手教程', twoTeam: true, usesAugments: false, showsCs: false, countsAsRecord: false },
  TUTORIAL_MODULE_1: { kind: 'pve', label: '新手教程', twoTeam: true, usesAugments: false, showsCs: false, countsAsRecord: false },
  TUTORIAL_MODULE_2: { kind: 'pve', label: '新手教程', twoTeam: true, usesAugments: false, showsCs: false, countsAsRecord: false },
  TUTORIAL_MODULE_3: { kind: 'pve', label: '新手教程', twoTeam: true, usesAugments: false, showsCs: false, countsAsRecord: false }
}

/**
 * PvE 队列集合（人机 / 教程 / 末日人机 / 怪兽入侵 / 奥德赛 / 无尽狂潮）。
 *
 * 来源：Akari `types/league-client/match-history.ts` 的 `isPveQueue`。
 * 当 `gameMode` 缺失或不在表里时用它兜底判断「不算战绩」。
 */
const PVE_QUEUES = new Set<number>([
  // 人机 + 教程
  31, 32, 33, 34, 35, 36, 52, 800, 801, 810, 820, 830, 831, 832, 840, 841, 842, 850, 851, 852, 860, 870, 880, 890,
  2000, 2010, 2020,
  // 大提莫节 / 新版末日人机
  90, 91, 92, 950, 951, 960, 961,
  // 怪兽入侵
  981, 982, 990,
  // 奥德赛
  1030, 1031, 1032, 1033, 1034, 1035, 1036, 1037, 1038, 1039, 1040, 1041, 1042, 1050, 1051, 1052, 1060, 1061,
  1070, 1071,
  // 无尽狂潮 STRAWBERRY
  1800, 1810, 1820, 1830, 1840, 1850, 1860, 1870, 1880, 1890,
  // 训练模式
  3140
])

export function isPveQueue(queueId?: number): boolean {
  return Boolean(queueId) && PVE_QUEUES.has(Number(queueId))
}

export interface GameModeInput {
  queueId?: number
  gameMode?: string
  gameType?: string
}

const FALLBACK: GameModeMeta = {
  kind: 'other',
  label: '未知模式',
  twoTeam: true,
  usesAugments: false,
  showsCs: true,
  countsAsRecord: true,
  pve: false
}

/**
 * 解析一局的模式信息。
 *
 * 优先级：`gameMode` 表内命中 → `gameType`（TUTORIAL_GAME 等）→ `isPveQueue(queueId)`。
 */
export function resolveGameMode(game: GameModeInput | null | undefined): GameModeMeta {
  if (!game) return FALLBACK
  const mode = String(game.gameMode ?? '').toUpperCase()
  const type = String(game.gameType ?? '').toUpperCase()
  const hit = MODE_META[mode]
  if (hit) return { ...hit, pve: hit.kind === 'pve' || hit.kind === 'swarm' }
  if (type === 'TUTORIAL_GAME') {
    return { ...MODE_META.TUTORIAL, pve: true }
  }
  if (isPveQueue(game.queueId)) {
    return { ...MODE_META.PRACTICETOOL, label: '人机 / 训练', pve: true }
  }
  if (mode === 'CUSTOM' || type === 'CUSTOM_GAME') {
    return { ...FALLBACK, label: '自定义游戏', countsAsRecord: true }
  }
  return { ...FALLBACK, label: mode ? mode : '未知模式' }
}

/** 只取中文显示名（队列名拿不到时用） */
export function gameModeLabel(game: GameModeInput | null | undefined): string {
  return resolveGameMode(game).label
}

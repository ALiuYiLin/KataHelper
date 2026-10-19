/**
 * 对局详情页里**拿不到**的数据，集中放这里，方便以后换真数据源。
 *
 * 实测结论（本机客户端，只读 GET；详见 docs/archive/lcu-api-opportunities.md）：
 * 1. **技能加点顺序**：`GET /lol-match-history/v1/games/{gameId}` 里没有任何逐级加点字段；
 *    `GET /lol-match-history/v1/game-timelines/{gameId}` 的 21 局事件里只出现过
 *    `CHAMPION_KILL` / `ELITE_MONSTER_KILL` / `BUILDING_KILL`，**没有 `SKILL_LEVEL_UP`**。
 * 2. **出装顺序的购买时间**：只有最终 6 件装备（`item0..item5` + 饰品 `item6`），
 *    时间线里同样**没有 `ITEM_PURCHASED`**，所以「什么时间买了什么」拿不到。
 *    装备本身（图标 / 中文名 / 金币）是**真实的**，只有时间列是占位。
 * 3. **评分与点评**：没有评分接口；`stats.totalPlayerScore` / `totalScoreRank`
 *    实测**恒为 0**，不能当 MVP/评分用。
 *
 * 页面里凡是引用这些常量的地方都写明了 `// TODO(数据源): …`。
 */

/** 技能键 -> 设计稿里的方块色（设计稿是字面量，这里换成 tokens.css 里最接近的实色） */
export const SKILL_TONES = {
  Q: 'var(--badge-double-bg)',
  E: 'var(--blade-gold)',
  W: 'var(--win)',
  R: 'var(--loss)'
} as const

export type SkillSlot = keyof typeof SKILL_TONES

export interface SkillOrderMock {
  /** 1-18 级每级升了什么 */
  levels: { level: number; slot: SkillSlot }[]
  /** 卡片右上角的口径说明 */
  headNote: string
  /** 底部汇总（每个技能点了几级） */
  summary: { slot: SkillSlot; label: string }[]
  /** 底部「下一级」提示 */
  nextNote: string
}

/**
 * TODO(数据源): LCU 对局数据里没有技能加点顺序（见文件头 §1）。
 * 这里是**设计稿 BHGgT 的字面数据**，等有第三方数据源（或自建统计）再替换。
 */
export const SKILL_ORDER_MOCK: SkillOrderMock = {
  levels: [
    { level: 1, slot: 'Q' },
    { level: 2, slot: 'E' },
    { level: 3, slot: 'W' },
    { level: 4, slot: 'Q' },
    { level: 5, slot: 'Q' },
    { level: 6, slot: 'R' },
    { level: 7, slot: 'Q' },
    { level: 8, slot: 'E' },
    { level: 9, slot: 'Q' },
    { level: 10, slot: 'E' },
    { level: 11, slot: 'R' },
    { level: 12, slot: 'E' },
    { level: 13, slot: 'E' },
    { level: 14, slot: 'W' },
    { level: 15, slot: 'W' },
    { level: 16, slot: 'R' },
    { level: 17, slot: 'W' },
    { level: 18, slot: 'W' }
  ],
  headNote: '主 Q › E › W · 15 级满级',
  summary: [
    { slot: 'Q', label: '5 级' },
    { slot: 'E', label: '5 级' },
    { slot: 'W', label: '5 级' },
    { slot: 'R', label: '3 级' }
  ],
  nextNote: '下一级：Q（16 级）'
}

/**
 * TODO(数据源): 出装顺序里的**购买时间**拿不到（见文件头 §2）。
 * 装备本身用真实的 `item0..item5`，只有这一列按序套用设计稿的时间。
 */
export const BUILD_TIME_MOCK = {
  times: ['09:12', '15:44', '21:08', '26:52', '30:16', '32:04'],
  trinketTime: '—'
}

/**
 * TODO(数据源): 评分（S-/A+）没有任何接口，`totalPlayerScore` 实测恒为 0。
 * 设计稿 BHGgT 的字面值。
 */
export const RATING_MOCK = 'S-'

/**
 * TODO(数据源): 「参团率高于同位置 92% 的玩家」需要有全服/同位置百分位数据，
 * LCU 没有任何全局统计接口。这是设计稿 BHGgT 的点评文案的后半句，
 * 前半句（伤害占比 / 全队第几）是真算的。
 */
export const PERCENTILE_NOTE_MOCK = '参团率高于同位置 92% 的玩家'

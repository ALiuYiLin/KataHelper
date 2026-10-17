/**
 * 「详尽」统计表的分组与字段定义。
 *
 * 移植自 LeagueAkari 的 `match-card/utils/details-table/groups.ts`（同一套 17 组 / 234 项口径），
 * 中文标签取自它的 `zh-CN/renderer/match-card.yaml`。
 *
 * 这里只是**字段清单**，不含取值逻辑：运行时按 `key` 去对局数据里取值
 * （LCU `games/{gameId}` 的 `participants[].stats`，以及 SGP `DETAILS` 的 participant 对象）。
 * 取不到值的字段在界面上显示为 `—`，不隐藏（保留分组结构的完整性）。
 */

/** 渲染方式（对应 Akari 的 render 取值，我们的实现见 DetailsTab.vue） */
export type DetailRender =
  | 'integer' // 整数
  | 'float' // 一位小数
  | 'percentage' // 0~1 的比例，显示成 12.3%
  | 'game-time' // 毫秒/秒 → 12:34
  | 'boolean' // 是/否
  | 'text' // 原样文本
  | 'position' // 位置缩写
  | 'akari-score' // Akari Score（我们自己算的）
  | 'auto' // 数字按整数/小数自动，其余原样

export interface DetailItem {
  /** 数据字段名 */
  key: string
  /** 中文标签 */
  label: string
  render?: DetailRender
  /** 数值后缀，如 '%'、'秒'、'金'。没有就不填 */
  unit?: string
}

export interface DetailGroup {
  /** 英文 slug，如 'combat-stats'（设计稿里分组头右侧会显示它） */
  slug: string
  /** 中文分组名，如 '战斗数据' */
  label: string
  items: DetailItem[]
}

export const DETAIL_GROUPS: DetailGroup[] = [
  {
    slug: 'combat-stats',
    label: '战斗数据',
    items: [
      { key: 'kills', label: '击杀', render: 'integer' },
      { key: 'deaths', label: '死亡', render: 'integer' },
      { key: 'assists', label: '助攻', render: 'integer' },
      { key: 'firstBloodKill', label: '一血', render: 'boolean' },
      { key: 'firstBloodAssist', label: '一血助攻', render: 'boolean' },
      { key: 'doubleKills', label: '双杀', render: 'integer' },
      { key: 'tripleKills', label: '三杀', render: 'integer' },
      { key: 'quadraKills', label: '四杀', render: 'integer' },
      { key: 'pentaKills', label: '五杀', render: 'integer' },
      { key: 'unrealKills', label: '超神', render: 'integer' },
      { key: 'killingSprees', label: '连杀', render: 'integer' },
      { key: 'largestKillingSpree', label: '最大连杀', render: 'integer' },
      { key: 'largestMultiKill', label: '最大多杀', render: 'integer' },
      { key: 'longestTimeSpentLiving', label: '最长存活时间', render: 'integer' },
      { key: 'largestCriticalStrike', label: '最大暴击伤害', render: 'integer' },
      { key: 'legendaryCount', label: '超神次数', render: 'integer' },
      { key: 'highestChampionDamage', label: '最高英雄伤害', render: 'boolean' },
      { key: 'damageGoldEfficiency', label: '伤转率', render: 'percentage' }
    ]
  },
  {
    slug: 'akari',
    label: 'Akari 评分',
    items: [{ key: 'akariScore', label: 'Akari Score', render: 'akari-score' }]
  },
  {
    slug: 'damage',
    label: '伤害数据',
    items: [
      { key: 'totalDamageDealtToChampions', label: '对英雄总伤害', render: 'text' },
      { key: 'physicalDamageDealtToChampions', label: '对英雄物理伤害', render: 'text' },
      { key: 'magicDamageDealtToChampions', label: '对英雄魔法伤害', render: 'text' },
      { key: 'trueDamageDealtToChampions', label: '对英雄真实伤害', render: 'text' },
      { key: 'totalDamageDealt', label: '总伤害输出', render: 'text' },
      { key: 'physicalDamageDealt', label: '物理伤害输出', render: 'text' },
      { key: 'magicDamageDealt', label: '魔法伤害输出', render: 'text' },
      { key: 'trueDamageDealt', label: '真实伤害输出', render: 'text' },
      { key: 'damageDealtToObjectives', label: '对战略点伤害', render: 'text' },
      { key: 'damageDealtToTurrets', label: '对防御塔伤害', render: 'text' },
      { key: 'damageDealtToBuildings', label: '对建筑物伤害', render: 'text' },
      { key: 'damageDealtToEpicMonsters', label: '对史诗野怪伤害', render: 'text' },
      { key: 'totalDamageTaken', label: '承受总伤害', render: 'text' },
      { key: 'physicalDamageTaken', label: '承受物理伤害', render: 'text' },
      { key: 'magicDamageTaken', label: '承受魔法伤害', render: 'text' },
      { key: 'magicalDamageTaken', label: '承受魔法伤害', render: 'text' },
      { key: 'trueDamageTaken', label: '承受真实伤害', render: 'text' },
      { key: 'damageSelfMitigated', label: '自我缓和的伤害', render: 'text' },
      { key: 'totalDamageShieldedOnTeammates', label: '为队友提供护盾量', render: 'text' }
    ]
  },
  {
    slug: 'cc',
    label: '控制',
    items: [
      { key: 'timeCCingOthers', label: '控制他人时长', render: 'integer' },
      { key: 'totalTimeCCDealt', label: '总控制时长', render: 'integer' },
      { key: 'totalTimeCrowdControlDealt', label: '总控制时长', render: 'integer' },
      { key: 'enemyChampionImmobilizations', label: '定身敌方英雄次数', render: 'integer' },
      { key: 'immobilizeAndKillWithAlly', label: '定身并与队友击杀', render: 'integer' },
      { key: 'knockEnemyIntoTeamAndKill', label: '将敌方拉入己方并击杀', render: 'integer' },
      { key: 'survivedThreeImmobilizesInFight', label: '三次定身后仍存活', render: 'integer' },
      { key: 'highestCrowdControlScore', label: '最高控制得分', render: 'integer' }
    ]
  },
  {
    slug: 'vision',
    label: '视野',
    items: [
      { key: 'visionScore', label: '视野得分', render: 'integer' },
      { key: 'wardsPlaced', label: '插眼数', render: 'integer' },
      { key: 'wardsKilled', label: '排眼数', render: 'integer' },
      { key: 'sightWardsBoughtInGame', label: '购买假眼数', render: 'integer' },
      { key: 'visionWardsBoughtInGame', label: '购买真眼数', render: 'integer' },
      { key: 'detectorWardsPlaced', label: '放置侦查守卫', render: 'integer' },
      { key: 'visionScorePerMinute', label: '每分钟视野得分', render: 'integer' },
      { key: 'wardTakedowns', label: '摧毁守卫数', render: 'integer' },
      { key: 'wardTakedownsBefore20M', label: '二十分钟前排眼数', render: 'integer' },
      { key: 'wardsGuarded', label: '守卫保护数', render: 'integer' },
      { key: 'twoWardsOneSweeperCount', label: '一次扫描清除两个眼', render: 'integer' },
      { key: 'controlWardsPlaced', label: '放置控制守卫', render: 'integer' },
      { key: 'stealthWardsPlaced', label: '放置隐形守卫', render: 'integer' },
      { key: 'visionScoreAdvantageLaneOpponent', label: '对线对手视野得分优势', render: 'float' }
    ]
  },
  {
    slug: 'buildings',
    label: '建筑',
    items: [
      { key: 'turretKills', label: '防御塔击杀', render: 'integer' },
      { key: 'turretTakedowns', label: '防御塔摧毁', render: 'integer' },
      { key: 'soloTurretsLategame', label: '后期单带拆塔', render: 'integer' },
      { key: 'turretsLost', label: '失去防御塔', render: 'integer' },
      { key: 'firstTowerKill', label: '首个防御塔摧毁', render: 'boolean' },
      { key: 'firstTowerAssist', label: '首个防御塔助攻', render: 'boolean' },
      { key: 'firstTurretKilled', label: '首个防御塔', render: 'integer' },
      { key: 'firstTurretKilledTime', label: '首个防御塔时间', render: 'game-time' },
      { key: 'turretPlatesTaken', label: '塔皮摧毁数', render: 'integer' },
      {
        key: 'kTurretsDestroyedBeforePlatesFall',
        label: '塔皮掉落前摧毁防御塔',
        render: 'integer'
      },
      { key: 'outerTurretExecutesBefore10Minutes', label: '十分钟前外塔击杀', render: 'integer' },
      { key: 'quickFirstTurret', label: '快速首塔', render: 'integer' },
      { key: 'takedownOnFirstTurret', label: '首塔击杀参与', render: 'integer' },
      { key: 'turretsTakenWithRiftHerald', label: '峡谷先锋摧毁防御塔', render: 'integer' },
      { key: 'multiTurretRiftHeraldCount', label: '先锋多塔摧毁', render: 'integer' },
      { key: 'inhibitorKills', label: '水晶击杀', render: 'integer' },
      { key: 'inhibitorTakedowns', label: '水晶摧毁', render: 'integer' },
      { key: 'inhibitorsLost', label: '失去水晶', render: 'integer' },
      { key: 'firstInhibitorKill', label: '首个水晶击杀', render: 'boolean' },
      { key: 'firstInhibitorAssist', label: '首个水晶助攻', render: 'boolean' },
      { key: 'lostAnInhibitor', label: '失去水晶', render: 'integer' },
      { key: 'nexusKills', label: '主水晶击杀', render: 'integer' },
      { key: 'nexusLost', label: '失去主水晶', render: 'integer' },
      { key: 'nexusTakedowns', label: '主水晶摧毁', render: 'integer' },
      { key: 'hadOpenNexus', label: '主水晶暴露', render: 'boolean' },
      { key: 'outnumberedNexusKill', label: '人数劣势主水晶摧毁', render: 'integer' },
      { key: 'objectivesStolen', label: '战略点偷取', render: 'integer' },
      { key: 'objectivesStolenAssists', label: '战略点偷取助攻', render: 'integer' }
    ]
  },
  {
    slug: 'economy',
    label: '经济',
    items: [
      { key: 'goldEarned', label: '获得金币', render: 'integer' },
      { key: 'goldSpent', label: '花费金币', render: 'integer' },
      { key: 'bountyGold', label: '赏金金币', render: 'integer' },
      { key: 'totalMinionsKilled', label: '补刀数', render: 'integer' },
      { key: 'laneMinionsFirst10Minutes', label: '前十分钟线上补刀', render: 'integer' },
      { key: 'twentyMinionsIn3SecondsCount', label: '三秒内二十补刀', render: 'integer' },
      { key: 'neutralMinionsKilled', label: '野怪击杀', render: 'integer' },
      { key: 'neutralMinionsKilledEnemyJungle', label: '敌方野区野怪', render: 'integer' },
      { key: 'neutralMinionsKilledTeamJungle', label: '己方野区野怪', render: 'integer' },
      { key: 'totalAllyJungleMinionsKilled', label: '己方野区野怪总数', render: 'integer' },
      { key: 'totalEnemyJungleMinionsKilled', label: '敌方野区野怪总数', render: 'integer' },
      { key: 'consumablesPurchased', label: '购买消耗品', render: 'integer' },
      { key: 'itemsPurchased', label: '购买装备', render: 'integer' },
      {
        key: 'earlyLaningPhaseGoldExpAdvantage',
        label: '早期对线阶段金币经验优势',
        render: 'integer'
      },
      { key: 'laningPhaseGoldExpAdvantage', label: '对线阶段金币经验优势', render: 'integer' },
      { key: 'maxCsAdvantageOnLaneOpponent', label: '对线对手最大补刀优势', render: 'integer' },
      { key: 'completeSupportQuestInTime', label: '按时完成辅助任务', render: 'integer' },
      { key: 'mejaisFullStackInTime', label: '按时满层杀人书', render: 'integer' }
    ]
  },
  {
    slug: 'healing',
    label: '治疗',
    items: [
      { key: 'totalHeal', label: '总治疗量', render: 'text' },
      { key: 'totalUnitsHealed', label: '治疗单位数', render: 'integer' },
      { key: 'totalHealsOnTeammates', label: '队友治疗量', render: 'text' },
      { key: 'effectiveHealAndShielding', label: '有效治疗和护盾', render: 'text' },
      { key: 'HealFromMapSources', label: '地图资源治疗', render: 'text' }
    ]
  },
  {
    slug: 'pings',
    label: '信号',
    items: [
      { key: 'allInPings', label: '开团信号', render: 'integer' },
      { key: 'assistMePings', label: '请求协助信号', render: 'integer' },
      { key: 'basicPings', label: '基础信号', render: 'integer' },
      { key: 'commandPings', label: '命令信号', render: 'integer' },
      { key: 'dangerPings', label: '危险信号', render: 'integer' },
      { key: 'enemyMissingPings', label: '敌人消失信号', render: 'integer' },
      { key: 'enemyVisionPings', label: '敌方视野信号', render: 'integer' },
      { key: 'getBackPings', label: '后退信号', render: 'integer' },
      { key: 'holdPings', label: '等待信号', render: 'integer' },
      { key: 'needVisionPings', label: '需要视野信号', render: 'integer' },
      { key: 'onMyWayPings', label: '正在路上信号', render: 'integer' },
      { key: 'pushPings', label: '推进信号', render: 'integer' },
      { key: 'retreatPings', label: '撤退信号', render: 'integer' },
      { key: 'visionClearedPings', label: '视野清除信号', render: 'integer' }
    ]
  },
  {
    slug: 'combat-advanced',
    label: '战斗进阶',
    items: [
      { key: 'soloKills', label: '单杀', render: 'integer' },
      { key: 'quickSoloKills', label: '快速单杀', render: 'integer' },
      { key: 'takedowns', label: '击杀参与', render: 'integer' },
      { key: 'outnumberedKills', label: '以少打多击杀', render: 'integer' },
      { key: 'multikills', label: '多杀', render: 'integer' },
      { key: 'multikillsAfterAggressiveFlash', label: '进攻性闪现多杀', render: 'integer' },
      { key: 'multiKillOneSpell', label: '单技能多杀', render: 'integer' },
      { key: 'killAfterHiddenWithAlly', label: '与队友藏身后击杀', render: 'integer' },
      { key: 'pickKillWithAlly', label: '与队友抓人', render: 'integer' },
      { key: 'killsWithHelpFromEpicMonster', label: '史诗野怪增益击杀', render: 'integer' },
      { key: 'takedownsBeforeJungleMinionSpawn', label: '野怪刷新前击杀', render: 'integer' },
      { key: 'takedownsFirstXMinutes', label: '前X分钟击杀', render: 'integer' },
      { key: 'takedownsAfterGainingLevelAdvantage', label: '等级优势击杀', render: 'integer' },
      { key: 'maxKillDeficit', label: '最大击杀劣势', render: 'integer' },
      { key: 'maxLevelLeadLaneOpponent', label: '对线对手最大等级领先', render: 'integer' },
      { key: 'takedownsInAlcove', label: '凹室击杀', render: 'integer' },
      { key: 'takedownsInEnemyFountain', label: '敌方泉水击杀', render: 'integer' },
      { key: 'killsNearEnemyTurret', label: '敌方塔下击杀', render: 'integer' },
      { key: 'killsUnderOwnTurret', label: '己方塔下击杀', render: 'integer' },
      {
        key: 'killsOnOtherLanesEarlyJungleAsLaner',
        label: '线上英雄早期支援击杀',
        render: 'integer'
      },
      { key: 'getTakedownsInAllLanesEarlyJungleAsLaner', label: '早期全线支援', render: 'integer' },
      { key: 'killsOnRecentlyHealedByAramPack', label: '击杀刚拾取治疗包的敌人', render: 'integer' }
    ]
  },
  {
    slug: 'objectives',
    label: '目标',
    items: [
      { key: 'baronTakedowns', label: '参与大龙击杀', render: 'integer' },
      { key: 'baronBuffGoldAdvantageOverThreshold', label: '大龙Buff金币优势', render: 'integer' },
      { key: 'earliestBaron', label: '最早大龙时间', render: 'game-time' },
      { key: 'earliestDragonTakedown', label: '最早小龙时间', render: 'game-time' },
      { key: 'dragonTakedowns', label: '参与小龙击杀', render: 'integer' },
      { key: 'riftHeraldTakedowns', label: '参与峡谷先锋击杀', render: 'integer' },
      { key: 'teamBaronKills', label: '团队大龙击杀', render: 'integer' },
      { key: 'teamElderDragonKills', label: '团队远古龙击杀', render: 'integer' },
      { key: 'teamRiftHeraldKills', label: '团队先锋击杀', render: 'integer' },
      { key: 'soloBaronKills', label: '单杀大龙', render: 'integer' },
      { key: 'elderDragonKillsWithOpposingSoul', label: '敌方有龙魂时的远古龙', render: 'integer' },
      { key: 'elderDragonMultikills', label: '远古龙增益多杀', render: 'integer' },
      { key: 'perfectDragonSoulsTaken', label: '完美龙魂', render: 'integer' },
      { key: 'epicMonsterSteals', label: '偷取史诗野怪', render: 'integer' },
      { key: 'epicMonsterStolenWithoutSmite', label: '无惩戒偷取史诗野怪', render: 'integer' },
      {
        key: 'epicMonsterKillsNearEnemyJungler',
        label: '敌方打野附近击杀史诗野怪',
        render: 'integer'
      },
      {
        key: 'epicMonsterKillsWithin30SecondsOfSpawn',
        label: '刷新30秒内击杀史诗野怪',
        render: 'integer'
      },
      {
        key: 'junglerTakedownsNearDamagedEpicMonster',
        label: '打野在受伤史诗野怪附近击杀',
        render: 'integer'
      },
      { key: 'voidMonsterKill', label: '虚空野怪击杀', render: 'integer' },
      { key: 'alliedJungleMonsterKills', label: '己方野怪击杀', render: 'integer' },
      { key: 'enemyJungleMonsterKills', label: '敌方野怪击杀', render: 'integer' },
      { key: 'scuttleCrabKills', label: '河蟹击杀', render: 'integer' },
      { key: 'buffsStolen', label: '偷取 BUFF', render: 'integer' },
      { key: 'jungleCsBefore10Minutes', label: '十分钟前野区补刀', render: 'integer' },
      { key: 'initialBuffCount', label: '初始 BUFF 数量', render: 'integer' },
      { key: 'initialCrabCount', label: '初始河蟹数量', render: 'integer' },
      { key: 'moreEnemyJungleThanOpponent', label: '反野数量领先', render: 'integer' },
      { key: 'baronKills', label: '大龙击杀', render: 'integer' },
      { key: 'dragonKills', label: '小龙击杀', render: 'integer' }
    ]
  },
  {
    slug: 'statistics',
    label: '统计',
    items: [
      { key: 'kda', label: 'KDA', render: 'float' },
      { key: 'killParticipation', label: '击杀参与率', render: 'percentage' },
      { key: 'damagePerMinute', label: '每分钟伤害', render: 'text' },
      { key: 'goldPerMinute', label: '每分钟金币', render: 'float' },
      { key: 'damageTakenOnTeamPercentage', label: '团队承伤占比', render: 'integer' },
      { key: 'teamDamagePercentage', label: '团队伤害占比', render: 'integer' }
    ]
  },
  {
    slug: 'abilities',
    label: '技能',
    items: [
      { key: 'abilityUses', label: '技能使用次数', render: 'integer' },
      { key: 'spell1Casts', label: 'Q技能施放', render: 'integer' },
      { key: 'spell2Casts', label: 'W技能施放', render: 'integer' },
      { key: 'spell3Casts', label: 'E技能施放', render: 'integer' },
      { key: 'spell4Casts', label: 'R技能施放', render: 'integer' },
      { key: 'summoner1Casts', label: '召唤师技能1施放', render: 'integer' },
      { key: 'summoner2Casts', label: '召唤师技能2施放', render: 'integer' }
    ]
  },
  {
    slug: 'survival-skills',
    label: '生存技巧',
    items: [
      { key: 'deathsByEnemyChamps', label: '被敌方英雄击杀', render: 'integer' },
      { key: 'survivedSingleDigitHpCount', label: '个位数生命存活', render: 'integer' },
      { key: 'tookLargeDamageSurvived', label: '承受大量伤害存活', render: 'integer' },
      {
        key: 'killedChampTookFullTeamDamageSurvived',
        label: '击杀后承受全队伤害存活',
        render: 'integer'
      },
      { key: 'saveAllyFromDeath', label: '救队友于死亡', render: 'integer' },
      { key: 'skillshotsDodged', label: '躲避技巧技能', render: 'integer' },
      { key: 'skillshotsHit', label: '命中技巧技能', render: 'integer' },
      { key: 'snowballsHit', label: '命中雪球', render: 'integer' },
      { key: 'dodgeSkillShotsSmallWindow', label: '短时间内躲避技巧技能', render: 'integer' },
      { key: 'landSkillShotsEarlyGame', label: '早期命中技巧技能', render: 'integer' },
      { key: 'blastConeOppositeOpponentCount', label: '爆炸果实击退敌人', render: 'integer' },
      { key: 'quickCleanse', label: '快速净化', render: 'integer' },
      { key: 'dancedWithRiftHerald', label: '与先锋共舞', render: 'integer' },
      { key: 'fistBumpParticipation', label: '碰拳参与', render: 'integer' }
    ]
  },
  {
    slug: 'teamfight',
    label: '团战',
    items: [
      { key: 'flawlessAces', label: '完美团灭', render: 'integer' },
      { key: 'doubleAces', label: '双重团灭', render: 'integer' },
      { key: 'acesBefore15Minutes', label: '十五分钟前团灭敌方', render: 'integer' },
      { key: 'fullTeamTakedown', label: '全队参与击杀', render: 'integer' },
      {
        key: 'shortestTimeToAceFromFirstTakedown',
        label: '首杀到团灭最短时间',
        render: 'game-time'
      },
      { key: '12AssistStreakCount', label: '12连助攻', render: 'integer' },
      { key: 'teleportTakedowns', label: '传送参与击杀', render: 'integer' }
    ]
  },
  {
    slug: 'game-state',
    label: '游戏状态',
    items: [
      { key: 'gameEndedInEarlySurrender', label: '重开投降', render: 'boolean' },
      { key: 'gameEndedInIGNBSurrender', label: '游戏以客户端内投降结束', render: 'boolean' },
      { key: 'gameEndedInSurrender', label: '游戏以投降结束', render: 'boolean' },
      { key: 'causedEarlySurrender', label: '导致提前投降', render: 'boolean' },
      { key: 'causedGameEndFromIGNBSurrender', label: '发起客户端内投降结束', render: 'boolean' },
      { key: 'earlySurrenderAccomplice', label: '提前投降同谋', render: 'boolean' },
      { key: 'teamEarlySurrendered', label: '队伍提前投降', render: 'boolean' },
      { key: 'teamIGNBSurrendered', label: '队伍客户端内投降', render: 'boolean' },
      {
        key: 'wasPremadeWithIGNBGameEndCauser',
        label: '与客户端内投降发起者预组队',
        render: 'boolean'
      },
      { key: 'wasPremadeWithSevereTransgressor', label: '与严重违规者预组队', render: 'boolean' },
      { key: 'wasSevereTransgressor', label: '严重违规者', render: 'boolean' },
      { key: 'hadAfkTeammate', label: '队友挂机', render: 'boolean' },
      { key: 'PlayerBehavior_IsHeroInCombat', label: '英雄处于战斗状态', render: 'boolean' },
      { key: 'positionAssignedByMatchmaking', label: '匹配系统分配位置', render: 'position' },
      { key: 'selectedRolePreferences', label: '选择的位置偏好', render: 'text' },
      { key: 'playedChampSelectPosition', label: '选择的英雄位置', render: 'integer' },
      { key: 'PlayerBehavior', label: '玩家行为', render: 'auto' }
    ]
  },
  {
    slug: 'misc',
    label: '其他',
    items: [
      { key: 'champLevel', label: '英雄等级', render: 'integer' },
      { key: 'champExperience', label: '英雄经验', render: 'text' },
      { key: 'timePlayed', label: '游玩时长', render: 'integer' },
      { key: 'totalTimeSpentDead', label: '死亡时长', render: 'integer' },
      { key: 'unseenRecalls', label: '未被发现回城', render: 'integer' },
      { key: 'perfectGame', label: '完美游戏', render: 'integer' },
      { key: 'gameLength', label: '游戏总时长', render: 'game-time' }
    ]
  }
]

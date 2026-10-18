<script setup lang="ts">
/**
 * 队伍一块（设计稿 FdsFG 的 `蓝色方` / `红色方`）。
 *
 * 结构照设计稿的几何来：
 *   蓝色方（玻璃卡：vertical gap10 pad18 radius18 blur）
 *     Head(34)：Bar 4×18 + 队名 + 胜率 + 竖线 + KDA + 标签 + 弹簧 + 已禁用 N/10
 *     Wall(horizontal gap10)：5 张 Card 220×289 横排
 *
 * Card 五段（48 / 40 / 22 / 44 / 88）：
 *   CHeader  Av 40 + 名字行（含更多按钮）+ 两行段位
 *   CStats   胜率 / KDA / 位置 / Akari（Akari 用 0~100 归一值，和设计稿一致）
 *   CTags    自己 / 小队 N / N 连胜 / Akari N
 *   CChamps  英雄池前 3（22×22）
 *   CMatchHistory  最近 3 局：英雄 + 队列 + 胜负 + KDA
 */
import { computed } from 'vue'
import PlayerCard from './PlayerCard.vue'
import type { PlayerCardVm } from './PlayerCard.vue'
import { getQueue } from '@renderer/constant'
import { useChampionStore } from '@renderer/store/champion'
import { getChampionIconUrl } from '@renderer/utils'
import type { RecentMatch } from './playerSummary'
import { buildPlayerTags, splitTags, type PlayerTag } from './playerTags'
import type { PlayerView, TeamView } from './types'

const props = defineProps<{
  team: TeamView
  /** 双方禁选上限（session.bans.numBans；拿不到时用双方实际禁选数） */
  banTotal: number
}>()

const championStore = useChampionStore()

function championName(championId: number): string {
  const champions = (championStore.champions ?? {}) as Record<string, { key: string; name: string }>
  const hit = Object.values(champions).find((item) => String(item.key) === String(championId))
  return hit?.name ?? ''
}

function championIcon(championId: number): string {
  return championName(championId) ? getChampionIconUrl(championId) : ''
}

/** 玩家槽位的图：已选/预选英雄 > 召唤师头像（profileIconId） */
function slotIcon(player: PlayerView): string | undefined {
  return player.pick?.icon ?? player.profileIcon
}

function slotInitial(player: PlayerView): string {
  return player.pick?.initial || player.name.slice(0, 1) || '?'
}

/** CHeader 的等级角标（设计稿是英雄等级；我们没有别人的熟练度就不渲染） */
function levelBadge(player: PlayerView): number | undefined {
  return player.levelBadge && player.levelBadge > 0 ? player.levelBadge : undefined
}

function winRateText(player: PlayerView): string {
  return player.summary ? `${player.summary.winRate}%` : '—'
}

/** 设计稿里胜率低于 50% 用红色 */
function lowWinRate(player: PlayerView): boolean {
  return Boolean(player.summary) && (player.summary?.winRate ?? 0) < 50
}

function kdaText(player: PlayerView): string {
  return player.summary ? player.summary.kda.toFixed(2) : '—'
}

/** 设计稿（当前版）：第 4 格是「场均单杀」，保留 1 位小数 */
function soloKillsText(player: PlayerView): string {
  const value = player.summary?.soloKills
  return value === null || value === undefined ? '—' : value.toFixed(1)
}

/** CTags：按「标签系统 · TAGS」设计稿生成（排序 + 软样式 + 4 个上限） */
function tagsOf(player: PlayerView): { visible: PlayerTag[]; overflow: number } {
  return splitTags(buildPlayerTags(player))
}

function allTagText(player: PlayerView): string {
  return buildPlayerTags(player)
    .map((tag) => tag.text)
    .join(' · ')
}

/** CMatchHistory：最近 3 局明细 */
function recentRows(player: PlayerView): RecentMatch[] {
  return player.summary?.recentMatches ?? []
}

function queueName(queueId: number): string {
  const queue = getQueue(queueId)
  // 设计稿这行显示「单双排 / 灵活组排」这种短标签，优先用 tag
  return queue?.tag || queue?.description || '对局'
}

/**
 * 队伍胜率数值的配色（设计稿：62% 绿、56% 琥珀 #E8A93C）。
 * 按档位来：≥60% 绿、45~59% 琥珀、<45% 红。
 */
/**
 * 一名玩家的卡片视图模型：把原来模板里直接调用的派生函数（头像/等级/胜率文案/标签/最近 20 局）
 * 预先算成纯数据，卡片组件只渲染。
 */
function playerVm(player: PlayerView): PlayerCardVm {
  const withSummary = Boolean(player.summary)
  const tags = tagsOf(player)
  return {
    key: player.key,
    me: player.me,
    name: player.name,
    order: player.order,
    level: levelBadge(player),
    avatarInitial: slotInitial(player),
    avatarIcon: slotIcon(player),
    rank: player.rank,
    flexRank: player.flexRank ?? '',
    winRateText: winRateText(player),
    winRateTone: !withSummary ? 'none' : lowWinRate(player) ? 'low' : 'win',
    kdaText: kdaText(player),
    hasSummary: withSummary,
    position: player.position ?? '',
    soloKillsText: soloKillsText(player),
    tags: tags.visible.map((tag) => ({
      id: tag.id,
      text: tag.text,
      color: tag.color,
      soft: true
    })),
    tagOverflow: tags.overflow,
    tagAllText: allTagText(player),
    history: recentRows(player).map((row) => ({
      win: row.win,
      championIcon: championIcon(row.championId),
      queueName: queueName(row.queueId),
      kda: row.kda
    })),
    style: cardStyle(player)
  }
}

const wrTone = computed(() => {
  const value = Number.parseInt(String(props.team.avgWinRate ?? '').replace(/[^\d]/g, ''), 10)
  if (!Number.isFinite(value)) return ''
  if (value >= 60) return 'team__wr-value--win'
  if (value >= 45) return 'team__wr-value--mid'
  return 'team__wr-value--loss'
})

/** 卡片描边：设计稿按开黑分组上色（小队 A 青 / B 蓝 / C 绿 / 无组默认） */
function cardStyle(player: PlayerView): Record<string, string> | undefined {
  return player.strokeColor ? { borderColor: player.strokeColor } : undefined
}

/** 更多按钮：把召唤师名字复制到剪贴板（设计稿这里是 12×12 的 More） */
async function copyName(player: PlayerView): Promise<void> {
  try {
    await navigator.clipboard.writeText(player.name)
  } catch {
    // 剪贴板不可用就算了，不值得打扰用户
  }
}
</script>

<template>
  <section class="team" :class="`team--${team.side}`">
    <!-- Head：Bar + 队名 + 胜率 + 竖线 + KDA + 徽标 + 弹簧 + 已禁用 -->
    <header class="team__head">
      <!-- 设计稿：蓝方 Bar 用 $win、红方用 $loss -->
      <span class="team__bar" :class="`team__bar--${team.side}`" />
      <span class="team__name">{{ team.name }}</span>
      <span class="team__wr">
        <span class="team__wr-label">胜率</span>
        <span class="team__wr-value" :class="wrTone">{{ team.avgWinRate ?? '—' }}</span>
      </span>
      <span class="team__vdiv" />
      <span class="team__kda">{{ team.avgKda ?? '—' }}</span>
      <span
        v-for="tag in team.tags ?? []"
        :key="tag.text"
        class="team__badge"
        :class="{ 'team__badge--soft': tag.soft }"
        :style="{ background: tag.color }">
        {{ tag.text }}
      </span>
      <span class="team__flex" />
      <span class="team__bans">
        {{ team.bansText ?? `已禁用 ${team.bans.length} / ${banTotal}` }}
      </span>
    </header>

    <!-- Wall：5 张卡横排 -->
    <div class="team__wall">
      <PlayerCard
        v-for="player in team.players"
        :key="player.key"
        :vm="playerVm(player)"
        @copy-name="copyName(player)" />
    </div>
  </section>
</template>

<style scoped src="./team-column.css"></style>

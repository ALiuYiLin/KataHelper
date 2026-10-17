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
import AppIcon from '@renderer/components/AppIcon.vue'
import Avatar from '@renderer/components/ui/Avatar.vue'
import { getQueue } from '@renderer/constant'
import { useChampionStore } from '@renderer/store/champion'
import { getChampionIconUrl } from '@renderer/utils'
import type { RecentMatch } from './playerSummary'
import { buildPlayerTags, softTagStyle, splitTags, type PlayerTag } from './playerTags'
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
      <article
        v-for="player in team.players"
        :key="player.key"
        class="card"
        :class="{ 'card--me': player.me }"
        :style="cardStyle(player)">
        <!-- CHeader -->
        <div class="card__head">
          <div class="card__av">
            <Avatar
              :size="40"
              :radius="10"
              :initial="slotInitial(player)"
              :src="slotIcon(player)"
              color="var(--slot)"
              :alt="player.name" />
            <span v-if="levelBadge(player)" class="card__lv">{{ levelBadge(player) }}</span>
            <span v-else class="card__order">{{ player.order }}</span>
          </div>
          <div class="card__titles">
            <div class="card__name-row">
              <span class="card__name" :title="player.name">{{ player.name }}</span>
              <span class="card__sp" />
              <button
                class="card__more"
                type="button"
                title="复制召唤师名字"
                @click.stop="copyName(player)">
                <AppIcon name="ellipsis" :size="12" />
              </button>
            </div>
            <span class="card__rank-row">
              <AppIcon name="swords" :size="10" />
              <span class="card__rank">{{ player.rank }}</span>
            </span>
            <span class="card__rank-row card__rank-row--flex">
              <AppIcon name="shield" :size="10" />
              <span class="card__rank">{{ player.flexRank || '未定级' }}</span>
            </span>
          </div>
        </div>

        <!-- CStats -->
        <div class="card__stats">
          <span class="stat">
            <span class="stat__label">胜率</span>
            <span
              class="stat__value"
              :class="{
                'stat__value--win': Boolean(player.summary) && !lowWinRate(player),
                'stat__value--low': lowWinRate(player)
              }">
              {{ winRateText(player) }}
            </span>
          </span>
          <span class="stat">
            <span class="stat__label">KDA</span>
            <span class="stat__value" :class="{ 'stat__value--win': Boolean(player.summary) }">
              {{ kdaText(player) }}
            </span>
          </span>
          <span class="stat">
            <span class="stat__label">位置</span>
            <span class="stat__value">{{ player.position || '—' }}</span>
          </span>
          <span class="stat">
            <span class="stat__label">单杀</span>
            <span class="stat__value" :class="{ 'stat__value--blade': Boolean(player.summary) }">
              {{ soloKillsText(player) }}
            </span>
          </span>
        </div>

        <!-- CTags（标签系统 · TAGS 设计稿：软标签 + 最多 4 个 + 溢出折叠） -->
        <div class="card__tags">
          <span
            v-for="tag in tagsOf(player).visible"
            :key="tag.id"
            class="ptag"
            :style="softTagStyle(tag.color)"
            :title="tag.text">
            {{ tag.text }}
          </span>
          <span
            v-if="tagsOf(player).overflow > 0"
            class="ptag ptag--more"
            :title="allTagText(player)">
            +{{ tagsOf(player).overflow }}
          </span>
        </div>

        <!-- CMatchHistory（设计稿新版：占满剩余高度，20 局可滚动 + 3px 滚动条） -->
        <div class="card__history">
          <div class="hist-list">
            <div
              v-for="(row, index) in recentRows(player)"
              :key="index"
              class="hist"
              :class="row.win ? 'hist--win' : 'hist--loss'">
              <span class="hist__champ">
                <img
                  v-if="championIcon(row.championId)"
                  :src="championIcon(row.championId)"
                  alt="" />
              </span>
              <span class="hist__queue">{{ queueName(row.queueId) }}</span>
              <span
                class="hist__result"
                :class="row.win ? 'hist__result--win' : 'hist__result--loss'">
                {{ row.win ? '胜' : '负' }}
              </span>
              <span class="hist__sp" />
              <span class="hist__kda tnum">{{ row.kda }}</span>
            </div>
          </div>

        </div>
      </article>
    </div>
  </section>
</template>

<style scoped>
/* ---------------- 队伍块：设计稿的玻璃容器 ---------------- */
.team {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 18px;
  border-radius: 18px;
  background: #0b0e149e;
  border: 1px solid var(--border);
  backdrop-filter: blur(18px);
}

.team__head {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 34px;
  min-width: 0;
}
/* 设计稿：蓝方 Bar = $win（绿），红方 Bar = $loss（红） */
.team__bar {
  width: 4px;
  height: 18px;
  border-radius: 2px;
}
.team__bar--blue {
  background: var(--win);
}
.team__bar--red {
  background: var(--loss);
}
.team__name {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-primary);
  white-space: nowrap;
}
.team__wr {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.team__wr-label {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
/* 设计稿：队均胜率是 13px bold，颜色按档位（≥60 绿 / 45~59 琥珀 / <45 红） */
.team__wr-value {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  font-weight: 700;
}
.team__wr-value--win {
  color: var(--win);
}
.team__wr-value--mid {
  color: #e8a93c;
}
.team__wr-value--loss {
  color: var(--loss);
}
.team__vdiv {
  width: 1px;
  height: 14px;
  background: var(--border);
}
/* 设计稿：队均 KDA 13px bold 主文本色 */
.team__kda {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  font-weight: 700;
  color: var(--text-primary);
}
/* 设计稿：徽标是实底色块 + 深色字（#0A0D13） */
/* 硬标签：实色底 + #0A0D13 文字（只给队伍 Head 用） */
.team__badge {
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 8px;
  border-radius: 6px;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: #0a0d13;
  white-space: nowrap;
}
.team__badge--soft {
  color: var(--text-secondary);
  font-weight: 500;
}
.team__flex {
  flex: 1;
}
.team__bans {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
  white-space: nowrap;
}

/* ---------------- Wall：5 张卡横排 ---------------- */
.team__wall {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 10px;
}

/* ---------------- Card 220×289 ---------------- */
.card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  /* 设计稿：卡片 244×321（头部 54 / 四格 40 / 标签 22 / 对局列表视口） */
  height: 321px;
  padding: 12px;
  border-radius: 12px;
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  overflow: hidden;
  min-width: 0;
}
.card--me {
  background: var(--party-row-bg, var(--blade-soft));
}

/* CHeader */
.card__head {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 54px;
  min-width: 0;
}
.card__av {
  position: relative;
  flex: none;
  width: 40px;
  height: 40px;
}
.card__lv,
.card__order {
  position: absolute;
  left: -2px;
  top: -2px;
  min-width: 20px;
  height: 14px;
  padding: 0 3px;
  border-radius: 4px;
  background: #000000b8;
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  line-height: 14px;
  text-align: center;
  color: #fff;
}
.card__titles {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1;
}
.card__name-row {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
}
.card__name {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.card__sp {
  flex: 1;
}
.card__more {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
}
.card__more:hover {
  background: var(--bg-hover);
  color: var(--text-primary);
}
.card__rank-row {
  display: flex;
  align-items: center;
  gap: 4px;
  color: var(--text-muted);
}
.card__rank-row--flex {
  opacity: 0.75;
}
.card__rank {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* CStats */
/* 设计稿 CStats：bg-panel 圆角面板（radius 9）+ 4 等分，无上下描边 */
.card__stats {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 4px;
  height: 40px;
  padding: 5px 0;
  border-radius: 9px;
  background: var(--bg-panel);
}
.stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1px;
  min-width: 0;
}
.stat__label {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
/* 设计稿：数值 13px bold，胜率/KDA 用 win 色、位置用主文本色、Akari 用赤刃强调色 */
.stat__value {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  font-weight: 700;
  color: var(--text-primary);
}
.stat__value--win {
  color: var(--win);
}
.stat__value--blade {
  color: var(--blade-strong);
}
.stat__value--low {
  color: var(--loss);
}

/* CTags */
/*
 * 标签行：设计稿规范是「一行最多 4 个，余量不足时整块换行、不截断文字」，
 * 所以这里允许换成两行（22 → 最多 44），历史区是 flex:1 会自动让位。
 */
.card__tags {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  min-height: 22px;
  max-height: 44px;
  overflow: hidden;
}
/* 软标签：底色 14% / 1px 描边 30% / 文字提亮（样式值由 softTagStyle() 给） */
.ptag {
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 7px;
  border-radius: 6px;
  border: 1px solid transparent;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  white-space: nowrap;
}
/* 溢出折叠：中性底 */
.ptag--more {
  background: #ffffff12;
  border-color: transparent;
  color: var(--text-secondary);
  font-weight: 500;
  cursor: default;
}

/* CMatchHistory：3 行 × 28 */
/*
 * 历史（设计稿新版）：CMatchHistory 是 fill_container —— 吃掉卡片剩余高度，
 * 里面 HistList 竖排 20 行、clip + 滚动，右侧另有一条 3px 的 ScrollTrack。
 */
.card__history {
  flex: 1;
  min-height: 0;
  display: flex;
  gap: 4px;
}
.hist-list {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--text-muted) var(--bg-panel);
}
/* 设计稿：3px 滚动条（槽 = bg-panel，thumb = text-muted，长度按内容比例） */
.hist-list::-webkit-scrollbar {
  width: 3px;
}
.hist-list::-webkit-scrollbar-track {
  background: var(--bg-panel);
  border-radius: 2px;
}
.hist-list::-webkit-scrollbar-thumb {
  background: var(--text-muted);
  border-radius: 2px;
}
/* 设计稿：整行按胜负上底色 + 左侧 2px 描边（win-soft / loss-soft，radius 6） */
.hist {
  display: flex;
  align-items: center;
  gap: 5px;
  height: 28px;
  padding: 0 5px;
  border-radius: 6px;
  min-width: 0;
  flex: none;
  border-left: 2px solid transparent;
}
.hist--win {
  background: var(--win-soft);
  border-left-color: var(--win);
}
.hist--loss {
  background: var(--loss-soft);
  border-left-color: var(--loss);
}
.hist__champ {
  width: 18px;
  height: 18px;
  border-radius: 4px;
  overflow: hidden;
  background: var(--slot);
  flex: none;
}
.hist__champ img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.hist__queue {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.hist__result {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
}
.hist__result--win {
  color: var(--win);
}
.hist__result--loss {
  color: var(--loss);
}
.hist__sp {
  flex: 1;
}
.hist__kda {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-primary);
  white-space: nowrap;
}
</style>

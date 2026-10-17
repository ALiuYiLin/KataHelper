<script setup lang="ts">
import { computed, ref } from 'vue'
import AppIcon from '@renderer/components/AppIcon.vue'
import Avatar from '@renderer/components/ui/Avatar.vue'
import { useChampionStore } from '@renderer/store/champion'
import { getChampionIconUrl } from '@renderer/utils'
import type { ChampionUsage } from './playerSummary'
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

function championInitial(championId: number): string {
  return championName(championId).slice(0, 1) || '?'
}

/** 近期战绩里的胜率（没有数据就 —） */
function gameWinRate(player: PlayerView): string {
  return player.summary ? `${player.summary.winRate}%` : '—'
}

function gameKda(player: PlayerView): string {
  return player.summary ? player.summary.kda.toFixed(2) : '—'
}

function gameAkari(player: PlayerView): string {
  return player.summary ? player.summary.akari.toFixed(2) : '—'
}

/** 英雄池前 3 */
function championPool(player: PlayerView): ChampionUsage[] {
  return (player.summary?.championPool ?? []).slice(0, 3)
}

/** 最近 5 局（左新右旧） */
function recentResults(player: PlayerView): ('W' | 'L')[] {
  return player.summary?.recent ?? []
}

/** 设计稿里胜率低于 50% 用红色 */
function lowWinRate(text?: string): boolean {
  if (!text) return false
  const value = Number.parseInt(text.replace(/[^\d]/g, ''), 10)
  return Number.isFinite(value) && value < 50
}

/** 玩家槽位的图：已选/预选英雄 > 召唤师头像（profileIconId） */
function slotIcon(player: PlayerView): string | undefined {
  return player.pick?.icon ?? player.profileIcon
}

function slotInitial(player: PlayerView): string {
  return player.pick?.initial || player.name.slice(0, 1) || '?'
}

/**
 * 组队色（v2）：角标 = `var(--party-N-solid)` 实底（tokens.css，设计稿 `$party-N-solid` 的悬空引用已补上），
 * 整行打底 = `var(--party-N-bg)`（半透明）。两项都走 tokens，无标记的玩家两样都没有。
 */
function partyStyle(player: PlayerView): Record<string, string> | undefined {
  const party = player.party
  if (!party) return undefined
  return { '--party-solid': party.solid, '--party-row-bg': party.bg }
}

const bans = computed(() => props.team.bans)
/** 设计稿里禁选方块只显示首字，悬停时给出完整英雄名 */
const hoveredBan = ref(-1)
</script>

<template>
  <section class="team" :class="`team--${team.side}`">
    <header class="team__head">
      <span class="team__bar" />
      <span class="team__name">{{ team.name }}</span>
      <span class="team__badge">{{ team.badge }}</span>
      <span class="team__flex" />
      <span class="team__ban-label">已禁用 {{ bans.length }} / {{ banTotal }}</span>
    </header>

    <div class="team__players">
      <div
        v-for="player in team.players"
        :key="player.key"
        class="player"
        :class="{ 'player--me': player.me, 'player--party': !!player.party }"
        :style="partyStyle(player)">
        <!-- CHeader：头像（带选人顺序）+ 名字 + 双段位 -->
        <div class="player__head">
          <div class="player__slot">
            <Avatar
              :size="40"
              :radius="11"
              :initial="slotInitial(player)"
              :src="slotIcon(player)"
              color="var(--slot)"
              :alt="player.name" />
            <span v-if="player.party" class="player__party">{{ player.party.id }}</span>
            <span class="player__order">{{ player.order }}</span>
          </div>
          <div class="player__titles">
            <span class="player__name">{{ player.name }}</span>
            <span class="player__rank-row">
              <AppIcon name="swords" :size="10" />
              <span class="player__rank">{{ player.rank }}</span>
            </span>
            <span v-if="player.flexRank" class="player__rank-row player__rank-row--flex">
              <AppIcon name="shield" :size="10" />
              <span class="player__rank">{{ player.flexRank }}</span>
            </span>
          </div>
        </div>

        <!-- CStats：胜率 / KDA / 位置 / Akari（没有近期战绩时显示 —） -->
        <div class="player__stats">
          <span class="stat">
            <span class="stat__label">胜率</span>
            <span
              class="stat__value"
              :class="{ 'stat__value--low': lowWinRate(gameWinRate(player)) }">
              {{ gameWinRate(player) }}
            </span>
          </span>
          <span class="stat">
            <span class="stat__label">KDA</span>
            <span class="stat__value">{{ gameKda(player) }}</span>
          </span>
          <span class="stat">
            <span class="stat__label">位置</span>
            <span class="stat__value">{{ player.position || '—' }}</span>
          </span>
          <span class="stat">
            <span class="stat__label">Akari</span>
            <span class="stat__value">{{ gameAkari(player) }}</span>
          </span>
        </div>

        <!-- CTags：自己 / 开黑 / 连胜连败 -->
        <div class="player__tags">
          <span v-if="player.me" class="ptag ptag--me">自己</span>
          <span v-if="player.party" class="ptag">小队 {{ player.party.id }}</span>
          <span
            v-if="player.summary && player.summary.streak !== 0"
            class="ptag"
            :class="player.summary.streak > 0 ? 'ptag--win' : 'ptag--loss'">
            {{ Math.abs(player.summary.streak) }} 连{{ player.summary.streak > 0 ? '胜' : '败' }}
          </span>
          <span v-if="player.summary" class="ptag ptag--muted">
            {{ player.summary.games }} 场 · {{ player.summary.wins }}W
          </span>
        </div>

        <!-- CChamps + CMatchHistory：英雄池（前 3）与最近 5 局胜负 -->
        <div class="player__foot">
          <span class="champs">
            <span
              v-for="champ in championPool(player)"
              :key="champ.championId"
              class="champ"
              :title="`${champ.games} 场 · 胜率 ${champ.winRate}%`">
              <img
                v-if="championIcon(champ.championId)"
                :src="championIcon(champ.championId)"
                alt="" />
              <span v-else class="champ__initial">{{ championInitial(champ.championId) }}</span>
            </span>
          </span>
          <span class="player__spacer" />
          <span class="history" :title="'最近 5 局（左新右旧）'">
            <i
              v-for="(result, index) in recentResults(player)"
              :key="index"
              class="history__dot"
              :class="result === 'W' ? 'history__dot--win' : 'history__dot--loss'" />
          </span>
        </div>
      </div>
    </div>

    <div class="bans">
      <div class="bans__head">
        <span class="bans__title">已禁用英雄</span>
        <span class="bans__flex" />
        <span
          class="bans__versus"
          :class="team.side === 'blue' ? 'bans__versus--red' : 'bans__versus--blade'">
          对手禁选
        </span>
      </div>
      <div class="bans__list">
        <div
          v-for="(ban, index) in bans"
          :key="ban.id"
          class="ban"
          :title="ban.name"
          @mouseenter="hoveredBan = index"
          @mouseleave="hoveredBan = -1">
          <Avatar
            :size="30"
            :radius="9"
            :initial="ban.initial"
            :src="ban.icon"
            color="var(--slot)"
            :alt="ban.name" />
          <span v-if="hoveredBan === index" class="ban__name">{{ ban.name }}</span>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.team {
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 18px;
  border-radius: var(--r-xl);
  background: var(--glass);
  border: 1px solid var(--border);
}
.team__head {
  flex: none;
  display: flex;
  align-items: center;
  gap: 10px;
}
.team__bar {
  width: 4px;
  height: 20px;
  border-radius: 2px;
  background: var(--blade);
}
.team--red .team__bar {
  background: var(--loss);
}
.team__name {
  font-family: var(--font-cn);
  font-size: 15px;
  font-weight: 700;
  color: var(--text-primary);
}
.team__badge {
  padding: 3px 8px;
  border-radius: 6px;
  background: var(--blade-soft);
  color: var(--blade-strong);
  font-family: var(--font-cn);
  font-size: 10px;
  font-weight: 600;
}
.team--red .team__badge {
  background: var(--loss-soft);
  color: var(--loss);
}
.team__flex {
  flex: 1;
}
.team__ban-label {
  font-family: var(--font-cn);
  font-size: 10px;
  color: var(--text-muted);
}

.team__players {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
  overflow-y: auto;
}
.player {
  flex: none;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 9px 11px;
  border-radius: 12px;
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  min-width: 0;
}
/* 整行组队色打底：设计稿 Player 节点的 $party-N-bg */
.player--party {
  background: var(--party-row-bg, var(--bg-elevated));
}
.player--me {
  background: var(--party-row-bg, var(--blade-soft));
  border-color: color-mix(in srgb, var(--blade) 45%, var(--border));
}

/* CHeader */
.player__head {
  display: flex;
  align-items: center;
  gap: 9px;
  min-width: 0;
}
.player__slot {
  position: relative;
  flex: none;
}
.player__titles {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}
.player__name {
  font-family: var(--font-cn);
  font-size: 12px;
  font-weight: 600;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.player__rank-row {
  display: flex;
  align-items: center;
  gap: 4px;
  color: var(--text-muted);
}
.player__rank-row--flex {
  opacity: 0.75;
}
.player__rank {
  font-family: var(--font-cn);
  font-size: 10px;
  color: var(--text-secondary);
  white-space: nowrap;
}

/* CStats：四项均分 */
.player__stats {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 4px;
  padding: 4px 0;
  border-top: 1px solid var(--border-glass-soft, var(--border));
  border-bottom: 1px solid var(--border-glass-soft, var(--border));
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
  font-size: 9px;
  color: var(--text-muted);
}
.stat__value {
  font-family: var(--font-body);
  font-size: 11.5px;
  font-weight: 600;
  color: var(--text-primary);
}
.stat__value--low {
  color: var(--loss);
}

/* CTags */
.player__tags {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
  min-height: 16px;
}
.ptag {
  padding: 1px 6px;
  border-radius: 4px;
  background: var(--bg-hover);
  font-family: var(--font-cn);
  font-size: 9px;
  color: var(--text-secondary);
  white-space: nowrap;
}
.ptag--me {
  background: var(--blade-soft);
  color: var(--blade-strong);
  font-weight: 600;
}
.ptag--win {
  background: var(--win-soft);
  color: var(--win);
}
.ptag--loss {
  background: var(--loss-soft);
  color: var(--loss);
}
.ptag--muted {
  background: transparent;
  color: var(--text-muted);
  padding-left: 0;
}

/* CChamps + CMatchHistory */
.player__foot {
  display: flex;
  align-items: center;
  gap: 6px;
}
.player__spacer {
  flex: 1;
}
.champs {
  display: flex;
  gap: 3px;
}
.champ {
  width: 20px;
  height: 20px;
  border-radius: 5px;
  overflow: hidden;
  background: var(--slot);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.champ img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.champ__initial {
  font-family: var(--font-cn);
  font-size: 9px;
  color: #fff;
}
.history {
  display: flex;
  gap: 2px;
}
.history__dot {
  width: 6px;
  height: 14px;
  border-radius: 2px;
  background: var(--slot);
}
.history__dot--win {
  background: var(--win);
}
.history__dot--loss {
  background: var(--loss);
}
.bans {
  flex: none;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 12px;
  background: var(--bg-elevated);
}
.bans__head {
  display: flex;
  align-items: center;
  gap: 8px;
}
.bans__title {
  font-family: var(--font-cn);
  font-size: 11px;
  font-weight: 600;
  color: var(--text-secondary);
}
.bans__flex {
  flex: 1;
}
.bans__versus {
  font-family: var(--font-cn);
  font-size: 10px;
}
.bans__versus--red {
  color: var(--loss);
}
.bans__versus--blade {
  color: var(--blade-strong);
}
.bans__list {
  display: flex;
  gap: 6px;
}
.ban {
  position: relative;
  flex: 1;
  min-width: 0;
  display: flex;
  justify-content: center;
}
.ban__name {
  position: absolute;
  z-index: 2;
  top: 32px;
  left: 50%;
  transform: translateX(-50%);
  padding: 3px 7px;
  border-radius: 6px;
  background: var(--bg-app);
  border: 1px solid var(--border);
  font-family: var(--font-cn);
  font-size: 10px;
  color: var(--text-primary);
  white-space: nowrap;
}
</style>

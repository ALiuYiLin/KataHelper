<script setup lang="ts">
import { computed, ref } from 'vue'
import Avatar from '@renderer/components/ui/Avatar.vue'
import type { PlayerView, TeamView } from './types'

const props = defineProps<{
  team: TeamView
  /** 双方禁选上限（session.bans.numBans；拿不到时用双方实际禁选数） */
  banTotal: number
}>()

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
        <div class="player__slot">
          <Avatar
            :size="44"
            :radius="12"
            :initial="slotInitial(player)"
            :src="slotIcon(player)"
            color="var(--slot)"
            :alt="player.name" />
          <!-- 开黑角标（v2）：头像左上角 15×15，实底 + 组号；无标记的玩家不渲染 -->
          <span v-if="player.party" class="player__party">{{ player.party.id }}</span>
          <span class="player__order">{{ player.order }}</span>
        </div>

        <div class="player__info">
          <div class="player__name-row">
            <span class="player__name">{{ player.name }}</span>
            <span v-if="player.me" class="player__tag player__tag--me">你</span>
            <!-- v2：行内不再有「组队N」文字标签，分组只由整行打底 + 头像左上角角标表达 -->
          </div>
          <div class="player__rank-row">
            <span class="player__rank">{{ player.rank }}</span>
            <span
              v-if="player.winRate"
              class="player__wr"
              :class="lowWinRate(player.winRate) ? 'player__wr--low' : ''">
              {{ player.winRate }}
            </span>
          </div>
        </div>

        <!-- TODO(数据源): 设计稿的「常用英雄」两格需要别人的熟练度
             （/lol-champion-mastery/v1/scouting，body 结构本机没实测）或逐人拉对局历史，
             现在没有数据源，先不渲染，避免给真实玩家编造常用英雄 -->
        <!-- TODO(数据源): 近 5 场胜负点同样没有批量接口，敌人的 puuid 还常常是 obfuscated 的 -->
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
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  border-radius: 12px;
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  min-width: 0;
}
/* 整行组队色打底（v2）：设计稿 Player 节点的 $party-N-bg，来自 --party-N-bg */
.player--party {
  background: var(--party-row-bg, var(--bg-elevated));
}
/* 「你」的整行高亮优先于组队色；未开黑时 --party-row-bg 无值 → 落到 --blade-soft */
.player--me {
  background: var(--party-row-bg, var(--blade-soft));
  border-color: var(--blade);
}
.player__slot {
  position: relative;
  flex: none;
  width: 44px;
  height: 44px;
}
/* 头像左上角 15×15 角标：实底 + 组号（设计稿 PartyBadge @0,0，cornerRadius=5，字号 9 加粗白字） */
.player__party {
  position: absolute;
  top: 0;
  left: 0;
  z-index: 1;
  width: 15px;
  height: 15px;
  border-radius: 5px;
  background: var(--party-solid, var(--bg-hover));
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: var(--font-body);
  font-size: 9px;
  font-weight: 700;
  color: #fff;
  line-height: 1;
}
.player__order {
  position: absolute;
  right: -4px;
  bottom: -4px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--bg-app);
  border: 1px solid var(--border-strong);
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: var(--font-body);
  font-size: 9px;
  font-weight: 700;
  color: var(--text-secondary);
}
.player__info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.player__name-row {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.player__name {
  font-family: var(--font-body);
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.player__tag {
  flex: none;
  padding: 2px 6px;
  border-radius: 5px;
  background: var(--bg-hover);
  color: var(--text-secondary);
  font-family: var(--font-cn);
  font-size: 9px;
  font-weight: 600;
}
.player__tag--me {
  background: var(--blade);
  color: #fff;
}
.player__rank-row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.player__rank {
  font-family: var(--font-cn);
  font-size: 11px;
  color: var(--text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.player__wr {
  flex: none;
  font-family: var(--font-cn);
  font-size: 11px;
  color: var(--win);
}
.player__wr--low {
  color: var(--loss);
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

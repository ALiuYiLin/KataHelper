<script setup lang="ts">
/**
 * 记分板（设计稿 `Scoreboard`，帧 i2bLtq「对局详情 · 全场数据」）。
 *
 * 双方各 5 人全部是**真实数据**（`getGameDetails` 实测返回全部 10 人 + 双方 team 统计）：
 * 英雄 / 等级 / 双召 / 主副系符文 / KDA / 参团率 / 伤害（含分项对比条）/ 补刀 / 视野 /
 * 6 件装备 + 饰品。
 *
 * - 段位：`GET /lol-ranked/v2/tiers`（拿不到是「—」）
 * - 标签：页面里按本局 stats 真算，见 `useMatchDetail.ts` 的 badgeLabels
 * - 开黑组队角标：对局数据里没有组队信息，所以留空位不画（不编）
 */
import AppIcon from '@renderer/components/AppIcon.vue'
import Avatar from '@renderer/components/ui/Avatar.vue'
import type { ScoreboardPlayer, TeamBlock } from './types'

defineProps<{ teams: TeamBlock[] }>()

/** 点某一行 → 让页面跳去看这个人的对局记录（父级一直往上抛到页面） */
const emit = defineEmits<{ selectPlayer: [puuid: string, name: string] }>()

function openPlayer(player: ScoreboardPlayer): void {
  if (!player.puuid) return
  emit('selectPlayer', player.puuid, player.name)
}

/** 对比条颜色：我 = 赤刃色，蓝方 = win，红方 = loss（与设计稿一致） */
function damageTone(player: ScoreboardPlayer): string {
  if (player.isMe) return 'var(--blade)'
  return player.teamId === 100 ? 'var(--win)' : 'var(--loss)'
}
</script>

<template>
  <section class="board">
    <div class="board__head">
      <span class="cell cell--champ">英雄</span>
      <span class="cell cell--spells">技能 · 符文</span>
      <span class="cell cell--player">玩家</span>
      <span class="cell cell--kda">KDA</span>
      <span class="cell cell--dmg">伤害</span>
      <span class="cell cell--cs">补刀</span>
      <span class="cell cell--vision">视野</span>
      <span class="cell cell--items">装备</span>
    </div>

    <div v-for="team in teams" :key="team.teamId" class="team">
      <div class="team__head">
        <span class="team__bar" :class="team.win ? 'team__bar--win' : 'team__bar--loss'" />
        <span class="team__name">{{ team.name }}</span>
        <span class="team__res" :class="team.win ? 'team__res--win' : 'team__res--loss'">
          {{ team.win ? '胜利' : '失败' }}
        </span>
        <span class="team__spacer" />
        <span class="team__sub tnum">
          {{ team.kills }} 击杀 · {{ team.goldText }} 经济 · {{ team.towerKills }} 座防御塔
        </span>
      </div>

      <div
        v-for="player in team.players"
        :key="player.participantId"
        class="row"
        :class="{ 'row--me': player.isMe }"
        :title="player.isMe ? '我' : `查看 ${player.name} 的对局记录`"
        :role="player.puuid ? 'button' : undefined"
        :tabindex="player.puuid ? 0 : undefined"
        @click="openPlayer(player)"
        @keydown.enter="openPlayer(player)">
        <span class="cell cell--champ">
          <span class="champ__slot" />
          <span class="champ">
            <Avatar :size="30" :radius="9" :src="player.championIcon" :initial="player.initial" />
            <span class="champ__level tnum">{{ player.level }}</span>
          </span>
        </span>

        <span class="cell cell--spells">
          <span v-for="(icon, index) in player.spellIcons" :key="index" class="spell">
            <img v-if="icon" :src="icon" alt="" />
          </span>
          <span class="spells__div" />
          <span
            v-if="player.primaryRune"
            class="rune rune--primary"
            :style="{ background: player.primaryRune.tone }"
            :title="player.primaryRune.name">
            <img v-if="player.primaryRune.icon" :src="player.primaryRune.icon" alt="" />
          </span>
          <span
            v-if="player.subRune"
            class="rune rune--sub"
            :style="{ background: player.subRune.tone }"
            :title="player.subRune.name">
            <img v-if="player.subRune.icon" :src="player.subRune.icon" alt="" />
          </span>
        </span>

        <span class="cell cell--player">
          <span class="player__name" :class="{ 'player__name--me': player.isMe }">
            {{ player.name }}
          </span>
          <span class="player__meta">
            <span class="player__rank">{{ player.rank }}</span>
            <span v-if="player.badges.length" class="player__badges">
              <span
                v-for="badge in player.badges"
                :key="badge.label"
                class="badge"
                :style="{ background: badge.background, color: badge.color }">
                <AppIcon
                  :name="badge.icon"
                  :size="9"
                  :style="{ color: badge.iconColor ?? badge.color }" />
                <span>{{ badge.label }}</span>
              </span>
            </span>
          </span>
        </span>

        <span class="cell cell--kda">
          <span class="value tnum">{{ player.kda }}</span>
          <span class="sub tnum">P/Kill {{ player.participation }}%</span>
        </span>

        <span class="cell cell--dmg">
          <span class="value value--dmg tnum">{{ player.damageText }}</span>
          <span class="dmg__track">
            <span
              class="dmg__fill"
              :style="{ width: `${player.damagePercent}%`, background: damageTone(player) }" />
          </span>
        </span>

        <span class="cell cell--cs">
          <span class="value tnum">{{ player.cs }}</span>
          <span class="sub tnum">{{ player.csPerMin }}</span>
        </span>

        <span class="cell cell--vision">
          <span class="value value--muted tnum">{{ player.vision }}</span>
        </span>

        <span class="cell cell--items">
          <span v-for="(icon, index) in player.items" :key="index" class="item">
            <img v-if="icon" :src="icon" alt="" />
          </span>
          <span class="items__div" />
          <span class="item item--trinket">
            <img v-if="player.trinket" :src="player.trinket" alt="" />
          </span>
        </span>
      </div>
    </div>
  </section>
</template>

<style scoped>
.board {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border-radius: var(--r-xl);
  background: var(--glass-2);
  border: 1px solid var(--border);
}

/* ---------- 表头 / 列宽（照设计稿的固定列宽） ---------- */
.board__head,
.row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 16px;
}
.board__head {
  flex: none;
  height: 30px;
  background: var(--bg-elevated);
  border-bottom: 1px solid var(--border);
}
.cell {
  display: flex;
  min-width: 0;
}
.board__head .cell {
  font-family: var(--font-cn);
  font-size: 10px;
  font-weight: 600;
  color: var(--text-muted);
}
.cell--champ {
  flex: none;
  width: 46px;
}
.cell--spells {
  flex: none;
  width: 84px;
  align-items: center;
  gap: 3px;
}
.cell--player {
  flex: 1;
  flex-direction: column;
  gap: 1px;
}
.cell--kda {
  flex: none;
  width: 92px;
  flex-direction: column;
  gap: 1px;
}
.cell--dmg {
  flex: none;
  width: 130px;
  flex-direction: column;
  gap: 3px;
}
.cell--cs {
  flex: none;
  width: 54px;
  flex-direction: column;
  align-items: flex-end;
  gap: 1px;
}
.cell--vision {
  flex: none;
  width: 44px;
  justify-content: flex-end;
}
.cell--items {
  flex: none;
  width: 130px;
  align-items: center;
  gap: 2px;
}

/* ---------- 队伍 ---------- */
.team {
  display: flex;
  flex-direction: column;
}
.team__head {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 26px;
  padding: 0 16px;
}
.team__bar {
  width: 3px;
  height: 14px;
  border-radius: 2px;
}
.team__bar--win {
  background: var(--win);
}
.team__bar--loss {
  background: var(--loss);
}
.team__name {
  font-family: var(--font-cn);
  font-size: 11.5px;
  font-weight: 700;
  color: var(--text-primary);
}
.team__res {
  padding: 2px 7px;
  border-radius: 5px;
  font-family: var(--font-cn);
  font-size: 9.5px;
  font-weight: 600;
}
.team__res--win {
  color: var(--win);
}
.team__res--loss {
  color: var(--loss);
}
.team__spacer {
  flex: 1;
}
.team__sub {
  font-family: var(--font-cn);
  font-size: 10px;
  color: var(--text-muted);
}

/* ---------- 玩家行 ---------- */
.row {
  height: 34px;
  border-bottom: 1px solid var(--border);
  cursor: pointer;
  transition: background 0.15s ease;
}
/* 能点进去看 TA 的战绩，所以给一点悬停反馈 */
.row:hover {
  background: var(--bg-hover);
}
.row:focus-visible {
  outline: 1px solid var(--blade);
  outline-offset: -1px;
}
.row--me {
  background: var(--blade-soft);
}
.champ__slot {
  flex: none;
  width: 14px;
  height: 15px;
}
.champ {
  position: relative;
  display: flex;
  align-items: center;
}
.champ__level {
  position: absolute;
  right: -1px;
  bottom: -1px;
  min-width: 15px;
  height: 13px;
  padding: 0 2px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 4px;
  background: var(--chip-dark);
  font-family: var(--font-body);
  font-size: 8.5px;
  font-weight: 700;
  color: var(--text-primary);
}
.spell,
.rune {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  background: var(--bg-elevated);
  border: 1px solid var(--border);
}
.spell {
  width: 17px;
  height: 17px;
  border-radius: 4px;
}
.spell img,
.rune img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.spells__div {
  flex: none;
  width: 1px;
  height: 14px;
  margin: 0 1px;
  background: var(--border);
}
.rune {
  border: none;
  border-radius: 50%;
}
.rune--primary {
  width: 17px;
  height: 17px;
}
.rune--sub {
  width: 12px;
  height: 12px;
}
.player__name {
  font-family: var(--font-body);
  font-size: 11.5px;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.player__name--me {
  color: var(--blade-strong);
  font-weight: 600;
}
.player__meta {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.player__rank {
  flex: none;
  font-family: var(--font-cn);
  font-size: 9.5px;
  color: var(--text-muted);
}
.player__badges {
  display: flex;
  align-items: center;
  gap: 3px;
  min-width: 0;
  overflow: hidden;
}
.badge {
  flex: none;
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 1px 5px;
  border-radius: 4px;
  font-family: var(--font-cn);
  font-size: 9px;
  font-weight: 600;
  white-space: nowrap;
}
.value {
  font-family: var(--font-body);
  font-size: 11.5px;
  font-weight: 600;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.value--dmg {
  font-size: 11px;
  color: var(--text-secondary);
}
.value--muted {
  font-weight: 400;
  color: var(--text-secondary);
}
.sub {
  font-family: var(--font-body);
  font-size: 9.5px;
  color: var(--text-muted);
}
.dmg__track {
  position: relative;
  width: 110px;
  height: 5px;
  border-radius: 3px;
  background: var(--bg-hover);
  overflow: hidden;
}
.dmg__fill {
  display: block;
  height: 100%;
  border-radius: 3px;
  opacity: 0.85;
}
.item {
  flex: none;
  width: 16px;
  height: 16px;
  border-radius: 4px;
  background: var(--slot);
  overflow: hidden;
}
.item img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.item--trinket {
  opacity: 0.7;
}
.items__div {
  flex: none;
  width: 1px;
  height: 14px;
  background: var(--border);
}
</style>

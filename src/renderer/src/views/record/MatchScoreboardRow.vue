<script setup lang="ts">
/** 记分板的一行（设计稿 MatchDetail · 概览）：英雄/双招/符文/KDA/伤害/补刀/经济/装备。 */
import type { ScoreboardPlayer } from '@renderer/views/match/types'

export interface ScoreboardRowVm {
  player: ScoreboardPlayer
  isMe: boolean
  kda: [string, string, string]
  ratio: string
}

defineProps<{ vm: ScoreboardRowVm }>()
const emit = defineEmits<{ open: [player: ScoreboardPlayer] }>()
</script>

<template>
  <div
    class="player"
    :class="{ 'player--me': vm.isMe }"
    :title="`查看 ${vm.player.name} 的对局记录`"
    @click="emit('open', vm.player)">
    <div class="player__id">
      <span class="avatar">
        <img v-if="vm.player.championIcon" :src="vm.player.championIcon" alt="" />
        <span v-else class="avatar__initial">{{ vm.player.initial }}</span>
        <i class="avatar__lv">{{ vm.player.level }}</i>
      </span>
      <span class="cfg">
        <span class="cfg__col">
          <i v-for="(icon, index) in vm.player.spellIcons" :key="index" class="cfg__spell">
            <img v-if="icon" :src="icon" alt="" />
          </i>
        </span>
        <span class="cfg__col">
          <i
            class="cfg__rune cfg__rune--k"
            :style="{ background: vm.player.keystoneRune?.tone ?? 'var(--slot)' }">
            <img v-if="vm.player.keystoneRune?.icon" :src="vm.player.keystoneRune.icon" alt="" />
          </i>
          <i
            class="cfg__rune"
            :style="{ background: vm.player.subRune?.tone ?? 'var(--slot)' }">
            <img v-if="vm.player.subRune?.icon" :src="vm.player.subRune.icon" alt="" />
          </i>
        </span>
      </span>
      <span class="names">
        <span class="names__name">{{ vm.player.name }}</span>
        <span class="names__rank">{{ vm.player.rank }}</span>
      </span>
    </div>

    <div class="cell cell--kda">
      <span class="kda-row">
        <b>{{ vm.kda[0] }}</b>
        <span class="kda-sep">/</span>
        <b class="kda-death">{{ vm.kda[1] }}</b>
        <span class="kda-sep">/</span>
        <b>{{ vm.kda[2] }}</b>
      </span>
      <span class="kda-sub">KDA {{ vm.ratio }} · 参团 {{ vm.player.participation }}%</span>
    </div>

    <div class="cell cell--dmg">
      <div
        class="dmg"
        :title="`对英雄造成的伤害 ${vm.player.damageText}（条长 = 相对全队最高伤害的占比）`">
        <span class="dmg__num">{{ vm.player.damageText }}</span>
        <i class="dmg__bar">
          <b
            class="dmg__seg dmg__seg--phys"
            :style="{ width: `${vm.player.damagePercent * (vm.player.damageParts.physical / 100)}%` }" />
          <b
            class="dmg__seg dmg__seg--magic"
            :style="{ width: `${vm.player.damagePercent * (vm.player.damageParts.magic / 100)}%` }" />
          <b
            class="dmg__seg dmg__seg--true"
            :style="{ width: `${vm.player.damagePercent * (vm.player.damageParts.true / 100)}%` }" />
        </i>
      </div>
      <div
        class="dmg dmg--taken"
        :title="`承受的伤害 ${vm.player.damageTakenText}（条长 = 相对全队最高承受的占比，与上面那条不可比）`">
        <span class="dmg__num dmg__num--taken">{{ vm.player.damageTakenText }}</span>
        <i class="dmg__bar">
          <b
            class="dmg__seg dmg__seg--phys"
            :style="{ width: `${vm.player.damageTakenPercent * (vm.player.takenParts.physical / 100)}%` }" />
          <b
            class="dmg__seg dmg__seg--magic"
            :style="{ width: `${vm.player.damageTakenPercent * (vm.player.takenParts.magic / 100)}%` }" />
          <b
            class="dmg__seg dmg__seg--true"
            :style="{ width: `${vm.player.damageTakenPercent * (vm.player.takenParts.true / 100)}%` }" />
        </i>
      </div>
    </div>

    <div class="cell cell--cs">
      <span class="cell__main">{{ vm.player.cs }}</span>
      <span class="cell__sub">{{ vm.player.csPerMin }}</span>
    </div>

    <div class="cell cell--gold">
      <span class="cell__main">{{ vm.player.goldText }}</span>
      <span class="cell__sub">{{ vm.player.goldPerMin }}</span>
    </div>

    <div class="items">
      <i v-for="(icon, index) in vm.player.items" :key="index" class="item">
        <img v-if="icon" :src="icon" alt="" />
      </i>
      <i class="item item--trinket">
        <img v-if="vm.player.trinket" :src="vm.player.trinket" alt="" />
      </i>
    </div>
  </div>
</template>

<style scoped>
.player {
  display: flex;
  align-items: center;
  gap: 8px;
  /* 设计稿 PlayerRow 高 51.1 */
  height: 51px;
  padding: 0 8px;
  border-radius: var(--r-md);
  cursor: pointer;
  transition: background 0.15s ease;
}

.player:hover {
  background: var(--bg-hover);
}

.player--me {
  background: var(--blade-soft);
}

.player__id {
  display: flex;
  align-items: center;
  gap: 7px;
  flex: 1;
  min-width: 0;
}

.avatar {
  position: relative;
  flex: none;
  /* 设计稿 Av 37.8 × 39 */
  width: 38px;
  height: 39px;
  border-radius: 9px;
  overflow: hidden;
  background: var(--slot);
  display: flex;
  align-items: center;
  justify-content: center;
}

.avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.avatar__initial {
  font-family: var(--font-cn);
  font-size: var(--fs-sm);
  font-weight: 700;
  color: #fff;
}

.avatar__lv {
  position: absolute;
  right: 0;
  bottom: 0;
  min-width: 18px;
  height: 14px;
  padding: 0 2px;
  border-radius: 4px 0 0 0;
  background: #0a0d13cc;
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  font-style: normal;
  color: #fff;
  text-align: center;
  line-height: 14px;
}

.cfg {
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 3px;
  flex: none;
}
/* 左列召唤师技能（竖排 2 个）｜右列符文（竖排 2 个） */
.cfg__col {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
}

.cfg__spell,
.cfg__rune {
  width: 16px;
  height: 16px;
  border-radius: 3px;
  overflow: hidden;
  background: var(--slot);
  display: flex;
  align-items: center;
  justify-content: center;
}

.cfg__spell img,
.cfg__rune img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.cfg__rune {
  width: 13px;
  height: 13px;
  border-radius: 50%;
}

.cfg__rune--k {
  background: var(--slot-strong, var(--slot));
}

.names {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

.names__name {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.player--me .names__name {
  color: var(--blade-strong);
  font-weight: 600;
}

.names__rank {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

.cell {
  flex: none;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 1px;
}

.cell--kda {
  /* 设计稿 KdaCell 117 */
  width: 117px;
}

.kda-row {
  display: flex;
  align-items: baseline;
  gap: 2px;
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-primary);
}

.kda-sep {
  color: var(--text-muted);
}

.kda-death {
  color: var(--loss);
}

/* 设计稿：击杀金 #E8A93C、死亡红 #E05568、助攻白 #E9EEF7 */
.kda-row b:first-child {
  color: var(--accent-gold);
}
.kda-row b:last-child {
  color: var(--text-primary);
}
.kda-death {
  color: var(--loss);
}

.kda-sub {
  white-space: nowrap;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

.cell--dmg {
  /* 设计稿 DmgCell 208.9 */
  width: 209px;
  gap: 3px;
}

.dmg {
  display: flex;
  align-items: center;
  gap: 6px;
}

.dmg__num {
  flex: none;
  width: 34px;
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
  text-align: right;
}

.dmg__bar {
  flex: 1;
  /* 三段（物理/魔法/真实）必须横向排布：之前是 block，三段会上下堆叠，
     4px 高的条里只有第一段可见 —— 这就是「只有红条、没有蓝条」的原因 */
  display: flex;
  height: 4px;
  border-radius: 2px;
  /* 设计稿 Bar 底 #222C3C */
  background: #222c3c;
  overflow: hidden;
}

.dmg__seg {
  display: block;
  height: 100%;
  flex: none;
}
/* 设计稿的三段颜色：物理 #E05568 / 魔法 #4C8DFF / 真实 #FFFFFF */
.dmg__seg--phys {
  background: #e05568;
}
.dmg__seg--magic {
  background: #4c8dff;
}
.dmg__seg--true {
  background: #fff;
}

.dmg--taken .dmg__bar b {
  background: var(--text-muted);
}

.cell--cs {
  /* 设计稿 CsCell 71.1 */
  width: 71px;
  align-items: flex-end;
}

.cell--gold {
  /* 设计稿 GoldCell 82.2 */
  width: 82px;
  align-items: flex-end;
}

.cell__main {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-primary);
}

.cell__sub {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

.items {
  flex: none;
  display: flex;
  gap: 2px;
  /* 设计稿 Items 160：7 格 × 20 + 6 × gap */
  width: 160px;
}

.item {
  /* 设计稿装备格 20×20（7 格 = 160） */
  width: 20px;
  height: 20px;
  border-radius: 4px;
  overflow: hidden;
  background: var(--slot);
  display: flex;
  align-items: center;
  justify-content: center;
}

.item img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.item--trinket {
  margin-left: 2px;
  outline: 1px solid var(--border);
}
/* 设计稿 DmgCell：造成 #FF8A7A、承受 #93A0B5（放末尾以确保覆盖） */
.dmg .dmg__num {
  color: #ff8a7a;
}
.dmg--taken .dmg__num {
  color: #93a0b5;
}
/* 设计稿 GoldCell 的值是金色 #E8A93C（补刀值才是白字） */
.cell--gold .cell__main {
  color: var(--accent-gold);
}
</style>

<script setup lang="ts">
/**
 * 「符文与加点」Tab（设计稿帧 `BHGgT`「对局详情 · 符文与加点」）。
 *
 * 左列：技能加点顺序 + 符文配置（10 位玩家）
 * 右列：对线差 · 15 分钟 + 出装顺序
 *
 * 真实数据：
 * - 符文配置：`stats.perkPrimaryStyle` / `perk0`（基石）/ `perkSubStyle`，图标走 DDragon runesReforged
 * - 对线差：`game-timelines` 里最接近 15:00 的帧（totalGold / minionsKilled+jungleMinionsKilled）
 * - 出装顺序：真实的 `item0..item5` + 饰品，中文名与金币来自 LCU items.json
 *
 * 占位数据（见 mock.ts 的 TODO(数据源)）：技能加点顺序、购买时间列、符文碎片列
 * （LCU 的 perk0..perk5 里没有碎片字段，只有 6 个符文，所以碎片显示「—」而不是编一个）。
 */
import { computed } from 'vue'
import GlassCard from '@renderer/components/ui/GlassCard.vue'
import Avatar from '@renderer/components/ui/Avatar.vue'
import StatusCard from '@renderer/components/ui/StatusCard.vue'
import { groupNumber } from '@renderer/utils/format'
import { SKILL_ORDER_MOCK, SKILL_TONES } from './mock'
import type { BuildRow, LaneRow, RuneRow } from './types'

const props = defineProps<{
  runeRows: RuneRow[]
  laneRows: LaneRow[]
  laneSupported: boolean
  buildRows: BuildRow[]
  buildTotalText: string
}>()

/** 对线差数值的配色：正 = win，负 = loss，0/拿不到 = 中性 */
function diffTone(value: number | null): string {
  if (value === null || value === 0) return 'diff--muted'
  return value > 0 ? 'diff--up' : 'diff--down'
}

/** 展示不了对线差时说清是哪一种情况 */
const laneEmptySub = computed(() =>
  props.laneSupported
    ? '没有识别出你在这一局的位置（拿不到 puuid 时无法把双方按位置配对）。'
    : '对线差只统计召唤师峡谷的对线期，这一局的模式没有对线阶段。'
)

/** 购买时间拿不到，鼠标悬停时说明来源 */
const BUILD_TIME_TITLE =
  'LCU 对局数据里没有购买时间（对局时间线里没有 ITEM_PURCHASED），这一列是设计稿占位值'
</script>

<template>
  <div class="main">
    <div class="main__left">
      <GlassCard class="skill" :padding="16" :gap="10" :radius="16">
        <template #header>
          <span class="card__title">技能加点顺序</span>
          <span class="card__spacer" />
          <span class="card__value" title="LCU 对局数据里没有技能加点，这里是设计稿占位值">
            {{ SKILL_ORDER_MOCK.headNote }}
          </span>
        </template>
        <div class="skill__cells">
          <div v-for="item in SKILL_ORDER_MOCK.levels" :key="item.level" class="skill__cell">
            <span class="skill__sq" :style="{ background: SKILL_TONES[item.slot] }">
              {{ item.slot }}
            </span>
            <span class="skill__lv tnum">{{ item.level }}</span>
          </div>
        </div>
        <div class="skill__summary">
          <span v-for="item in SKILL_ORDER_MOCK.summary" :key="item.slot" class="skill__sum">
            <span
              class="skill__sq skill__sq--small"
              :style="{ background: SKILL_TONES[item.slot] }">
              {{ item.slot }}
            </span>
            <span class="skill__sum-label">{{ item.label }}</span>
          </span>
          <span class="card__spacer" />
          <span class="skill__next">{{ SKILL_ORDER_MOCK.nextNote }}</span>
        </div>
      </GlassCard>

      <GlassCard :padding="16" :gap="10" :radius="16">
        <template #header>
          <span class="card__title">符文配置</span>
          <span class="card__spacer" />
          <span class="card__value tnum">{{ runeRows.length }} 位玩家</span>
        </template>
        <div class="runes__head">
          <span class="runes__col runes__col--player">玩家</span>
          <span class="runes__col runes__col--primary">主系</span>
          <span class="runes__col runes__col--keystone">基石</span>
          <span class="runes__col runes__col--sub">副系</span>
          <span class="runes__col runes__col--shards">碎片</span>
        </div>
        <div class="runes__list">
          <div
            v-for="row in runeRows"
            :key="row.participantId"
            class="rune"
            :class="{ 'rune--me': row.isMe }">
            <span class="runes__col runes__col--player">
              <Avatar :size="26" :radius="8" :src="row.championIcon" :initial="row.initial" />
              <span class="rune__name" :class="{ 'rune__name--me': row.isMe }">{{ row.name }}</span>
            </span>
            <span class="runes__col runes__col--primary">
              <span
                v-if="row.primary"
                class="rune__icon rune__icon--primary"
                :style="{ background: row.primary.tone }">
                <img v-if="row.primary.icon" :src="row.primary.icon" alt="" />
              </span>
              <span class="rune__label">{{ row.primary?.name ?? '—' }}</span>
            </span>
            <span class="runes__col runes__col--keystone" :title="row.detail">
              <span
                v-if="row.keystone"
                class="rune__icon rune__icon--keystone"
                :style="{ background: row.keystone.tone }">
                <img v-if="row.keystone.icon" :src="row.keystone.icon" alt="" />
              </span>
              <span class="rune__label rune__label--strong">{{ row.keystone?.name ?? '—' }}</span>
            </span>
            <span class="runes__col runes__col--sub">
              <span
                v-if="row.sub"
                class="rune__icon rune__icon--primary"
                :style="{ background: row.sub.tone }">
                <img v-if="row.sub.icon" :src="row.sub.icon" alt="" />
              </span>
              <span class="rune__label">{{ row.sub?.name ?? '—' }}</span>
            </span>
            <span
              class="runes__col runes__col--shards rune__shards"
              title="LCU 对局数据里没有符文碎片字段（perk0..perk5 只有 6 个符文）">
              —
            </span>
          </div>
        </div>
      </GlassCard>
    </div>

    <aside class="main__rail">
      <GlassCard v-if="laneSupported && laneRows.length" :padding="16" :gap="6" :radius="16">
        <template #header>
          <span class="card__title">对线差 · 15 分钟</span>
          <span class="card__spacer" />
          <span class="card__value">经济 / 补刀</span>
        </template>
        <div
          v-for="row in laneRows"
          :key="row.position"
          class="lane"
          :class="{ 'lane--me': row.isMe }">
          <span class="lane__pos">{{ row.position }}</span>
          <span class="lane__pair">
            <Avatar
              :size="22"
              :radius="7"
              :src="row.mine?.championIcon"
              :initial="row.mine?.initial ?? '?'" />
            <span class="lane__vs">vs</span>
            <Avatar
              :size="22"
              :radius="7"
              :src="row.enemy?.championIcon"
              :initial="row.enemy?.initial ?? '?'" />
          </span>
          <span class="card__spacer" />
          <span class="lane__value tnum" :class="diffTone(row.goldDiff)">{{ row.goldText }}</span>
          <span class="lane__value lane__value--cs tnum" :class="diffTone(row.csDiff)">
            {{ row.csText }}
          </span>
        </div>
        <p class="lane__note">
          口径：时间线里最接近 15:00 的那一帧（整分钟快照，不是官方的精确 15 分钟对线差）
        </p>
      </GlassCard>
      <StatusCard v-else state="empty" title="这一局没有对线差" :sub="laneEmptySub" />

      <GlassCard :padding="16" :gap="6" :radius="16">
        <template #header>
          <span class="card__title">出装顺序</span>
          <span class="card__spacer" />
          <span class="card__value tnum">总价 {{ buildTotalText }}</span>
        </template>
        <div
          v-for="row in buildRows"
          :key="row.key"
          class="build"
          :class="{ 'build--trinket': row.isTrinket }">
          <span class="build__time tnum" :title="BUILD_TIME_TITLE">{{ row.time }}</span>
          <span class="build__icon">
            <img v-if="row.icon" :src="row.icon" alt="" />
          </span>
          <span class="build__name">{{ row.name }}</span>
          <span class="build__gold tnum">{{ row.gold ? groupNumber(row.gold) : '' }}</span>
        </div>
        <p v-if="!buildRows.length" class="card__empty">没有拿到这一局的装备数据</p>
      </GlassCard>
    </aside>
  </div>
</template>

<style scoped>
.main {
  flex: 1;
  min-height: 0;
  display: flex;
  gap: 16px;
  align-items: flex-start;
}
.main__left {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.main__rail {
  flex: none;
  width: 290px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

/* ---------- 卡片头 ---------- */
.card__title {
  font-family: var(--font-cn);
  font-size: 12px;
  font-weight: 600;
  color: var(--text-primary);
}
.card__spacer {
  flex: 1;
}
.card__value {
  font-family: var(--font-cn);
  font-size: 10.5px;
  color: var(--text-muted);
}
.card__empty {
  font-family: var(--font-cn);
  font-size: 11px;
  color: var(--text-muted);
}

/* ---------- 技能加点（占位数据） ---------- */
.skill__cells {
  display: flex;
  gap: 4px;
}
.skill__cell {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}
.skill__sq {
  width: 24px;
  height: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 7px;
  font-family: var(--font-body);
  font-size: 11px;
  font-weight: 700;
  color: var(--text-primary);
}
.skill__sq--small {
  width: 18px;
  height: 18px;
  border-radius: 5px;
  font-size: 9px;
}
.skill__lv {
  font-family: var(--font-body);
  font-size: 9px;
  color: var(--text-muted);
}
.skill__summary {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border-radius: var(--r-md);
  background: var(--bg-elevated);
}
.skill__sum {
  display: flex;
  align-items: center;
  gap: 5px;
}
.skill__sum-label {
  font-family: var(--font-cn);
  font-size: 10.5px;
  color: var(--text-secondary);
}
.skill__next {
  font-family: var(--font-cn);
  font-size: 10.5px;
  font-weight: 600;
  color: var(--blade-strong);
}

/* ---------- 符文配置 ---------- */
.runes__head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 4px 4px;
}
.runes__col {
  display: flex;
  align-items: center;
  min-width: 0;
}
.runes__head .runes__col {
  font-family: var(--font-cn);
  font-size: 9.5px;
  color: var(--text-muted);
}
.runes__col--player {
  flex: 1;
  gap: 8px;
}
.runes__col--primary {
  flex: none;
  width: 96px;
  gap: 6px;
}
.runes__col--keystone {
  flex: none;
  width: 132px;
  gap: 6px;
}
.runes__col--sub {
  flex: none;
  width: 92px;
  gap: 6px;
}
.runes__col--shards {
  flex: none;
  width: 54px;
  gap: 3px;
}
.runes__list {
  display: flex;
  flex-direction: column;
}
.rune {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 35px;
  padding: 0 4px;
  border-bottom: 1px solid var(--border);
}
.rune--me {
  background: var(--blade-soft);
}
.rune__name {
  min-width: 0;
  font-family: var(--font-body);
  font-size: 11.5px;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.rune__name--me {
  color: var(--blade-strong);
  font-weight: 600;
}
.rune__icon {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  overflow: hidden;
}
.rune__icon--primary {
  width: 18px;
  height: 18px;
}
.rune__icon--keystone {
  width: 20px;
  height: 20px;
}
.rune__icon img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.rune__label {
  min-width: 0;
  font-family: var(--font-cn);
  font-size: 10.5px;
  color: var(--text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.rune__label--strong {
  font-weight: 600;
  color: var(--text-primary);
}
.rune__shards {
  font-family: var(--font-body);
  font-size: 11px;
  color: var(--text-muted);
}

/* ---------- 对线差 ---------- */
.lane {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 32px;
  padding: 0 2px;
  border-radius: var(--r-sm);
}
.lane--me {
  background: var(--blade-soft);
}
.lane__pos {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 22px;
  border-radius: 6px;
  background: var(--bg-elevated);
  font-family: var(--font-cn);
  font-size: 10px;
  color: var(--text-secondary);
}
.lane__pair {
  display: flex;
  align-items: center;
  gap: 4px;
}
.lane__vs {
  font-family: var(--font-body);
  font-size: 9px;
  color: var(--text-muted);
}
.lane__value {
  flex: none;
  width: 52px;
  text-align: right;
  font-family: var(--font-body);
  font-size: 10.5px;
  font-weight: 600;
}
.lane__value--cs {
  width: 36px;
  font-weight: 400;
}
.diff--up {
  color: var(--win);
}
.diff--down {
  color: var(--loss);
}
.diff--muted {
  color: var(--text-muted);
}
.lane__note {
  padding-top: 4px;
  font-family: var(--font-cn);
  font-size: 9.5px;
  color: var(--text-muted);
}

/* ---------- 出装顺序 ---------- */
.build {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 40px;
  padding: 0 2px;
  border-bottom: 1px solid var(--border);
}
.build--trinket {
  height: 34px;
  border-bottom: none;
}
.build__time {
  flex: none;
  width: 36px;
  font-family: var(--font-body);
  font-size: 10px;
  color: var(--text-muted);
}
.build__icon {
  flex: none;
  width: 26px;
  height: 26px;
  border-radius: 8px;
  background: var(--slot);
  overflow: hidden;
}
.build__icon img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.build__name {
  flex: 1;
  min-width: 0;
  font-family: var(--font-cn);
  font-size: 11.5px;
  font-weight: 500;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.build--trinket .build__name {
  font-weight: 400;
  color: var(--text-secondary);
}
.build__gold {
  flex: none;
  width: 52px;
  text-align: right;
  font-family: var(--font-body);
  font-size: 11px;
  color: var(--blade-gold);
}
.build--trinket .build__gold {
  color: var(--text-muted);
}
</style>

<script setup lang="ts">
/**
 * 「构建」tab —— 设计稿 `d0Ve37`（TabBuilds，324 高）。
 *
 * 三块：
 * 1. `PlayerPicker`（40）：在 10 个玩家之间切换
 * 2. `SkillSection`（94）：1 级到满级的 Q/W/E/R 方块 + 先满顺序（`R › Q › E › W · 18 级满`）
 * 3. `BuySection`（余下）：装备购买顺序（图标 + 时间），用 → 串起来
 *
 * 数据来自 **SGP DETAILS**（`SKILL_LEVEL_UP` / `ITEM_PURCHASED`）——LCU 给不出这两样。
 * SGP 拉不到（老对局/跨区）时这里会显示原因，但玩家切换与装备图标仍可用（时间显示 —）。
 */
import { computed, ref, watch } from 'vue'
import AppIcon from '@renderer/components/AppIcon.vue'
import type { BuildStep, ScoreboardPlayer } from './types'

const props = defineProps<{
  players: ScoreboardPlayer[]
  /** 默认选中的玩家（通常是「本人」） */
  defaultPuuid?: string
  /** participantId → 1 级到满级的技能顺序 */
  skillOrders: Map<number, string[]>
  /** participantId → 先满顺序（`Q › W › R › E`） */
  skillMaxOrder: Map<number, string>
  /** participantId → 购买顺序 */
  buildSteps: Map<number, BuildStep[]>
  loading: boolean
  error: string
}>()

/** 技能块配色：和设计稿的四色一致（走主题变量，深浅主题都能用） */
const SKILL_TONE: Record<string, string> = {
  Q: 'var(--badge-blue-fg)',
  W: 'var(--win)',
  E: 'var(--badge-gold-fg)',
  R: 'var(--loss)'
}

const selectedId = ref<number>(0)

watch(
  () => props.players,
  (list) => {
    if (!list.length) return
    const preferred = list.find((item) => item.puuid && item.puuid === props.defaultPuuid)
    // 已有选中且还在列表里就不动（避免切换局时跳回本人）
    if (selectedId.value && list.some((item) => item.participantId === selectedId.value)) return
    selectedId.value = (preferred ?? list[0]).participantId
  },
  { immediate: true }
)

const selected = computed<ScoreboardPlayer | undefined>(() =>
  props.players.find((item) => item.participantId === selectedId.value)
)

/** 18 个技能点格子（不足 18 也能正常显示） */
const skillCells = computed(() => {
  const order = props.skillOrders.get(selectedId.value) ?? []
  return order.map((key, index) => ({ key, level: index + 1 }))
})

const maxOrderText = computed(() => {
  const order = props.skillMaxOrder.get(selectedId.value) ?? ''
  const count = skillCells.value.length
  if (!order) return count ? `${count} 个技能点（SGP 没给先满顺序）` : ''
  return `${order} · ${count} 级满`
})

const steps = computed<BuildStep[]>(() => props.buildSteps.get(selectedId.value) ?? [])

const totalGold = computed(() =>
  steps.value.filter((s) => !s.isTrinket).reduce((sum, s) => sum + s.gold, 0)
)
const totalText = computed(() => {
  const count = steps.value.filter((s) => !s.isTrinket && s.gold > 0).length
  return `共 ${count} 件成品 · 总价 ${totalGold.value.toLocaleString('en-US')}`
})
</script>

<template>
  <div class="builds">
    <!-- 1) 玩家切换 -->
    <div class="picker">
      <span class="picker__label">选择玩家</span>
      <div class="picker__list">
        <button
          v-for="player in players"
          :key="player.participantId"
          class="picker__item"
          :class="{ 'picker__item--active': player.participantId === selectedId }"
          type="button"
          :title="player.championName || player.name"
          @click="selectedId = player.participantId">
          <span class="picker__av">
            <img v-if="player.championIcon" :src="player.championIcon" alt="" />
            <span v-else>{{ player.initial }}</span>
          </span>
          <span class="picker__name">{{ player.name }}</span>
        </button>
      </div>
      <span v-if="selected" class="picker__current">
        {{ selected.name }} · {{ selected.championName || '未知英雄' }} ·
        {{ selected.rank || '未定级' }}
      </span>
    </div>

    <!-- 2) 技能构建 -->
    <section class="skill">
      <header class="section__head">
        <span class="section__title">技能构建</span>
        <span class="section__note">{{ maxOrderText }}</span>
      </header>
      <div v-if="skillCells.length" class="skill__cells">
        <div v-for="cell in skillCells" :key="cell.level" class="skill__cell">
          <span class="skill__sq" :style="{ borderColor: SKILL_TONE[cell.key] ?? 'var(--border)' }">
            <span
              class="skill__key"
              :style="{ color: SKILL_TONE[cell.key] ?? 'var(--text-secondary)' }">
              {{ cell.key }}
            </span>
          </span>
          <span class="skill__lv">{{ cell.level }}</span>
        </div>
      </div>
      <div v-else class="section__empty">
        <AppIcon :name="loading ? 'loader-circle' : 'triangle-alert'" :size="14" />
        <span>{{ loading ? '正在从 SGP 拉技能加点…' : error || '这一局没有技能加点数据' }}</span>
      </div>
    </section>

    <!-- 3) 出装顺序 -->
    <section class="buy">
      <header class="section__head">
        <span class="section__title">装备购买顺序</span>
        <span class="section__note">{{ totalText }}</span>
      </header>
      <div v-if="steps.length" class="buy__seq">
        <template v-for="(step, index) in steps" :key="step.key">
          <div class="buy__step" :class="{ 'buy__step--trinket': step.isTrinket }">
            <span class="buy__icon" :title="`${step.name} · ${step.gold} 金`">
              <img v-if="step.icon" :src="step.icon" alt="" />
            </span>
            <span class="buy__time">{{ step.time }}</span>
          </div>
          <span v-if="index < steps.length - 1" class="buy__arrow">→</span>
        </template>
      </div>
      <div v-else class="section__empty">
        <span>拿不到出装顺序</span>
      </div>
    </section>
  </div>
</template>

<style scoped>
.builds {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

/* --------------------------------------------------------------- picker */
.picker {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 40px;
}
.picker__label {
  flex: none;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.picker__list {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
}
.picker__item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 32px;
  padding: 0 8px 0 4px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--bg-panel);
  cursor: pointer;
  transition:
    border-color 0.15s ease,
    background 0.15s ease;
}
.picker__item:hover {
  border-color: var(--blade);
}
.picker__item--active {
  border-color: var(--blade);
  background: var(--blade-soft);
}
.picker__av {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  overflow: hidden;
  background: var(--slot);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: #fff;
}
.picker__av img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.picker__name {
  max-width: 74px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
}
.picker__item--active .picker__name {
  color: var(--text-primary);
  font-weight: 600;
}
.picker__current {
  margin-left: auto;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* ---------------------------------------------------------- section head */
.section__head {
  display: flex;
  align-items: baseline;
  gap: 8px;
  height: 18px;
}
.section__title {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-primary);
}
.section__note {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.section__empty {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 0;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

/* ---------------------------------------------------------------- skills */
.skill {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.skill__cells {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}
.skill__cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
}
.skill__sq {
  width: 34px;
  height: 34px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--slot);
  display: flex;
  align-items: center;
  justify-content: center;
}
.skill__key {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  font-weight: 700;
}
.skill__lv {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

/* ------------------------------------------------------------------ buy */
.buy {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.buy__seq {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.buy__step {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
}
.buy__icon {
  width: 34px;
  height: 34px;
  border-radius: 8px;
  overflow: hidden;
  background: var(--slot);
  border: 1px solid var(--border);
  display: flex;
  align-items: center;
  justify-content: center;
}
.buy__icon img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.buy__step--trinket .buy__icon {
  border-style: dashed;
  opacity: 0.8;
}
.buy__time {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.buy__arrow {
  color: var(--text-muted);
  font-size: var(--fs-xs);
}
</style>

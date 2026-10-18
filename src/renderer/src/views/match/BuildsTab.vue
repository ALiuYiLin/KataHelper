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
import { useChampionStore } from '@renderer/store/champion'
import { useGameStore } from '@renderer/store/game'
import { getAbilityIconUrl, primeAbilityIcons } from '@renderer/utils/abilityIcon'
import type { BuildStep, ScoreboardPlayer } from './types'

const championStore = useChampionStore()
const gameStore = useGameStore()

/**
 * 技能图标：DDragon 的英雄数据里 `spells[0..3]` 就是 Q/W/E/R，
 * 图标 URL 规则与 `getChampionIconUrl` 同一个 CDN（设计稿 d0Ve37 的 Sq 方块就是它）。
 * 拿不到（没走过 /connect、数据里没有 spells）时返回空串，格子里退回键位字母。
 */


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
function championAlias(championId: number): string {
  const champions = (championStore.champions ?? {}) as Record<string, { key?: string; id?: string }>
  const hit = Object.values(champions).find((item) => String(item.key) === String(championId))
  return hit?.id ?? ''
}

/**
 * 技能图标：文件名必须查英雄详情 JSON（见 docs/image-resources.md §4.5），
 * 所以这里先 `primeAbilityIcons(alias)` 拉一次（带内存缓存），拿到后 URL 是同步拼的。
 * `iconTick` 用来触发重算 —— 详情回来时字母格子会自动变成图标。
 */
const iconTick = ref(0)
watch(
  () => [selectedId.value, gameStore.version] as const,
  async () => {
    const alias = championAlias(selected.value?.championId ?? 0)
    if (!alias) return
    await primeAbilityIcons(alias)
    iconTick.value += 1
  },
  { immediate: true }
)

const skillCells = computed(() => {
  const order = props.skillOrders.get(selectedId.value) ?? []
  const alias = championAlias(selected.value?.championId ?? 0)
  // 图标按英雄取一次，18 个格子复用（同一个技能会重复出现）
  void iconTick.value
  const icons: Record<string, string> = {}
  for (const key of ['Q', 'W', 'E', 'R'] as const) icons[key] = getAbilityIconUrl(alias, key)
  return order.map((key, index) => ({ key, level: index + 1, icon: icons[key] ?? '' }))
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
            <span v-if="player.participantId === selectedId" class="picker__me">本人</span>
          </span>
        </button>
      </div>
      <span v-if="selected" class="picker__current">
        {{ selected.name }} · {{ selected.championName || '未知英雄' }} ·
        {{ selected.lane || '分路未知' }}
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
          <span class="skill__sq">
            <img v-if="cell.icon" :src="cell.icon" alt="" />
            <span
              class="skill__key"
              :style="{ background: SKILL_TONE[cell.key] ?? 'var(--bg-hover)' }">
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
.picker__me {
  position: absolute;
  left: 50%;
  bottom: -7px;
  transform: translateX(-50%);
  padding: 0 5px;
  border-radius: 6px;
  background: var(--blade);
  color: #fff;
  font-family: var(--font-cn);
  font-size: 10px;
  font-weight: 700;
  line-height: 14px;
  white-space: nowrap;
}

/* 设计稿 PlayerPicker 的头像 36.1、圆角 radius-md2、选中项 2px 赤刃描边 */
.picker__av {
  position: relative;
  width: 36px;
  height: 36px;
  border-radius: 10px;
  overflow: visible;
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
/* 设计稿 Sq 37.8×37.8：技能图标铺满 + 右下角键位徽标 */
/* 设计稿 Sq 37.8×37.8：技能图标铺满 + 右下角彩色键位徽标 */
.skill__sq {
  position: relative;
  width: 38px;
  height: 38px;
  border-radius: 10px;
  border: 1px solid var(--border);
  background: var(--slot);
  overflow: visible;
  display: flex;
  align-items: center;
  justify-content: center;
}
.skill__key {
  position: absolute;
  right: -4px;
  bottom: -3px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  border: 2px solid var(--bg-elevated);
  font-family: var(--font-body);
  font-size: 10px;
  font-weight: 700;
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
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

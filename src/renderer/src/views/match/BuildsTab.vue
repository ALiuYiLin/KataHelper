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
  <div class="builds flex flex-col gap-[10px]">
    <!-- 1) 玩家切换 -->
    <div class="picker flex min-h-[40px] items-center gap-[10px]">
      <span class="picker__label flex-none font-cjk text-xs text-subtle">选择玩家</span>
      <div class="picker__list flex flex-wrap items-center gap-1">
        <button
          v-for="player in players"
          :key="player.participantId"
          class="picker__item inline-flex h-8 cursor-pointer items-center gap-[5px] rounded-[999px] border py-0 pr-2 pl-1 transition-[border-color,background] duration-150 ease-[cubic-bezier(.25,.1,.25,1)]"
          :class="
            player.participantId === selectedId
              ? 'picker__item--active border-primary bg-accent-soft'
              : 'border-border bg-panel hover:border-primary'
          "
          type="button"
          :title="player.championName || player.name"
          @click="selectedId = player.participantId">
          <span
            class="picker__av relative inline-flex size-9 items-center justify-center rounded-md bg-slot font-cjk text-xs text-white [&_img]:size-full [&_img]:object-cover">
            <img v-if="player.championIcon" :src="player.championIcon" alt="" />
            <span v-else>{{ player.initial }}</span>
            <span
              v-if="player.participantId === selectedId"
              class="picker__me absolute -bottom-[7px] left-1/2 -translate-x-1/2 rounded-[6px] bg-primary px-[5px] font-cjk text-[10px] leading-[14px] font-bold whitespace-nowrap text-white"
              >本人</span
            >
          </span>
        </button>
      </div>
      <span v-if="selected" class="picker__current ml-auto truncate font-cjk text-xs text-subtle">
        {{ selected.name }} · {{ selected.championName || '未知英雄' }} ·
        {{ selected.lane || '分路未知' }}
      </span>
    </div>

    <!-- 2) 技能构建 -->
    <section class="skill flex flex-col gap-[6px]">
      <header class="section__head flex h-[18px] items-baseline gap-2">
        <span class="section__title font-cjk text-xs font-semibold text-foreground">技能构建</span>
        <span class="section__note font-cjk text-xs text-subtle">{{ maxOrderText }}</span>
      </header>
      <div v-if="skillCells.length" class="skill__cells flex flex-wrap gap-[6px]">
        <div
          v-for="cell in skillCells"
          :key="cell.level"
          class="skill__cell flex flex-col items-center gap-[2px]">
          <span
            class="skill__sq relative flex h-[38px] w-[38px] items-center justify-center rounded-md border border-border bg-slot">
            <img v-if="cell.icon" :src="cell.icon" alt="" />
            <span
              class="skill__key absolute -right-[4px] -bottom-[3px] flex size-4 items-center justify-center rounded-full border-2 border-elevated font-sans text-[10px] font-bold text-white"
              :style="{ background: SKILL_TONE[cell.key] ?? 'var(--bg-hover)' }">
              {{ cell.key }}
            </span>
          </span>
          <span class="skill__lv font-sans text-xs text-subtle">{{ cell.level }}</span>
        </div>
      </div>
      <div v-else class="section__empty flex items-center gap-[6px] py-2 font-cjk text-xs text-subtle">
        <AppIcon :name="loading ? 'loader-circle' : 'triangle-alert'" :size="14" />
        <span>{{ loading ? '正在从 SGP 拉技能加点…' : error || '这一局没有技能加点数据' }}</span>
      </div>
    </section>

    <!-- 3) 出装顺序 -->
    <section class="buy flex flex-col gap-[6px]">
      <header class="section__head flex h-[18px] items-baseline gap-2">
        <span class="section__title font-cjk text-xs font-semibold text-foreground">装备购买顺序</span>
        <span class="section__note font-cjk text-xs text-subtle">{{ totalText }}</span>
      </header>
      <div v-if="steps.length" class="buy__seq flex flex-wrap items-center gap-[6px]">
        <template v-for="(step, index) in steps" :key="step.key">
          <div
            class="buy__step flex flex-col items-center gap-[3px]"
            :class="{ 'buy__step--trinket': step.isTrinket }">
            <span
              class="buy__icon flex size-[34px] items-center justify-center overflow-hidden rounded-sm border border-border bg-slot [&_img]:size-full [&_img]:object-cover"
              :class="step.isTrinket ? 'border-dashed opacity-80' : ''"
              :title="`${step.name} · ${step.gold} 金`">
              <img v-if="step.icon" :src="step.icon" alt="" />
            </span>
            <span class="buy__time font-sans text-xs text-subtle">{{ step.time }}</span>
          </div>
          <span v-if="index < steps.length - 1" class="buy__arrow text-xs text-subtle">→</span>
        </template>
      </div>
      <div v-else class="section__empty flex items-center gap-[6px] py-2 font-cjk text-xs text-subtle">
        <span>拿不到出装顺序</span>
      </div>
    </section>
  </div>
</template>

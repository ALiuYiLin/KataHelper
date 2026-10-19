<script setup lang="ts">
/**
 * 战绩列表的一行 —— 照设计稿 `MatchRow`（组件 `L08CcY`）的三段式做：
 *
 *   MatchRow 868×98（底色 win-soft / loss-soft，左侧 3×98 Bar）
 *   ├── Left
 *   │   ├── L1 (44)：头像44(+开黑角标) · Config(双招 17×17 + 符文 17/14) ·
 *   │   │            ChampCol 104（名字 14 + 位置 11）· KdaCol 104（KDA 13 + 比值 11）·
 *   │   │            DmgCol 84（占比 12 + 数值 9.5）· CsCol 70（补刀 13 + 每分钟 11）
 *   │   ├── L2 (26)：胜负 12 · 6 件装备 20×20 · 战绩徽标（实底彩块 + 9 图标 + 9 字）
 *   │   └── L3 (18)：队列 12 · 时长 12 · 相对时间 11 · 地图 9.5
 *   └── Roster 190×88：蓝方 5 行 + 分隔线 + 红方 5 行（16 行高，头像 16 + 名字 9）
 *
 * 样式全部工具类化（原来 `match-row.css` 329 行）：设计稿的 13.3 / 15.6 / 8.9 这类
 * 小数间距按 1:1 写成 `gap-[13.3px]` 这种任意值，**不要**取整 —— 行高与列宽是累加的，
 * 取整会让 KDA / 装备两列的横向位置整体漂 1~2px。
 */
import { computed } from 'vue'
import AppIcon from '@renderer/components/AppIcon.vue'
import Avatar from './Avatar.vue'
import MatchRowRoster from './MatchRowRoster.vue'
import MatchRowTags from './MatchRowTags.vue'
import { MAX_BADGES, resolveBadge } from './badge'
import { MATCH_MAX_VISIBLE, hiddenTagText, matchHardStyle, matchSoftStyle } from './matchTags'
import type { MatchRowData } from './types'

const props = withDefaults(defineProps<{ match: MatchRowData; expanded?: boolean }>(), {
  expanded: false
})
defineEmits<{ click: [] }>()

const ITEM_SLOTS = 6

const slots = computed(() => {
  const list = (props.match.items ?? []).slice(0, ITEM_SLOTS)
  while (list.length < ITEM_SLOTS) list.push(undefined)
  return list
})

/** 战绩标签：最多 4 个（设计稿 Badge1–4），样式按标签名（剥掉 xN 后缀）查表 */
const badges = computed(() =>
  (props.match.badges ?? [])
    .slice(0, MAX_BADGES)
    .map((label) => ({ label, style: resolveBadge(label) }))
)

/**
 * 战绩列表项标签（设计稿 `OdKLm` / `todo.md` 第四节）：
 * 一行最多 3 枚 + 「+2」折叠；多杀是实心硬标签、全场/队内第一是软标签。
 * 没有 `matchTags` 时退回旧的 `badges` 字符串（兼容）。
 */
const visibleTags = computed(() => {
  if (props.match.matchTags?.length) return props.match.matchTags.slice(0, MATCH_MAX_VISIBLE)
  return []
})

const hiddenTags = computed(() => {
  const all = props.match.matchTags ?? []
  return all.length > MATCH_MAX_VISIBLE ? all.slice(MATCH_MAX_VISIBLE) : []
})

const hiddenText = computed(() => hiddenTagText(hiddenTags.value))

function tagStyle(tag: { kind: string; color: string }): Record<string, string> {
  return tag.kind === 'hard' ? matchHardStyle(tag.color) : matchSoftStyle(tag.color)
}

/** Config 里的双招（设计稿是两格 17×17） */
const spells = computed(() => {
  const list = (props.match.spells ?? []).slice(0, 2)
  while (list.length < 2) list.push(undefined)
  return list
})

const rosterBlue = computed(() => props.match.roster?.blue ?? [])
const rosterRed = computed(() => props.match.roster?.red ?? [])

/**
 * 行的底色：常态走 win/loss 的 row 令牌（半透明色混合），展开态换成更实的同色。
 * 两条 `bg-*` 不能同时挂在 class 上（谁赢由 CSS 顺序决定，不随 class 顺序），所以算出来只给一个。
 */
const rowBgClass = computed(() => {
  if (props.expanded) return props.match.win ? 'bg-[#35c08a1f]' : 'bg-[#e055681f]'
  return props.match.win ? 'bg-[var(--row-win)]' : 'bg-[var(--row-loss)]'
})
</script>

<template>
  <div
    class="mrow flex min-h-[98px] min-w-0 cursor-pointer items-center gap-[13.3px] rounded-[13.3px] px-[15.6px] py-[11.1px] transition-[filter] duration-150 ease-[cubic-bezier(.25,.1,.25,1)] hover:brightness-[1.12]"
    :class="[match.win ? 'mrow--win' : 'mrow--loss', expanded ? 'mrow--expanded' : '', rowBgClass]"
    role="button"
    tabindex="0"
    @click="$emit('click')">
    <span
      class="mrow__bar h-[98px] w-[3px] flex-none rounded-[2px]"
      :class="match.win ? 'bg-win' : 'bg-loss'" />

    <div class="mrow__left flex min-w-0 flex-1 flex-col pl-0.5">
      <!-- L1：头像 / 双招符文 / 英雄 / KDA / 伤害 / 补刀 -->
      <div class="mrow__l1 flex h-[51px] min-w-0 items-center gap-[11.1px]">
        <div
          class="mrow__avatar relative size-[44px] flex-none rounded-[12px]"
          :class="match.win ? '[outline:2px_solid_var(--win)]' : '[outline:2px_solid_var(--loss)]'">
          <Avatar
            :size="44"
            :radius="12"
            :src="match.championIcon"
            :initial="match.championName.slice(0, 1)"
            :alt="match.championName" />
          <span
            v-if="match.party?.size"
            class="mrow__duo absolute -bottom-0.5 left-0 inline-flex h-[13px] items-center gap-px rounded-[4px] bg-[var(--blade)] px-1 font-sans text-xs text-white">
            <AppIcon name="users" :size="8" />
            <span>{{ match.party.size }}</span>
          </span>
        </div>

        <div class="mrow__config flex flex-none flex-row items-center gap-[3.3px]">
          <span class="mrow__spells flex flex-col items-center gap-0.5">
            <span
              v-for="(spell, index) in spells"
              :key="index"
              class="mrow__spell inline-flex size-[18.9px] items-center justify-center overflow-hidden rounded-[6px] border border-border bg-elevated">
              <img v-if="spell" :src="spell" class="size-full object-cover" alt="" />
            </span>
          </span>
          <span class="mrow__runes flex flex-col items-center gap-0.5">
            <span
              class="mrow__rune mrow__rune--k inline-flex size-[18.9px] items-center justify-center overflow-hidden rounded-[10px] bg-elevated">
              <img
                v-if="match.runes?.keystone"
                :src="match.runes.keystone"
                class="size-full object-cover"
                alt="" />
            </span>
            <span
              class="mrow__rune mrow__rune--s inline-flex size-[15.6px] items-center justify-center overflow-hidden rounded-[6px] bg-elevated">
              <img
                v-if="match.runes?.secondary"
                :src="match.runes.secondary"
                class="size-full object-cover"
                alt="" />
            </span>
          </span>
        </div>

        <div class="mrow__champ w-[115.6px] min-w-0 flex-none">
          <div class="mrow__name-row flex min-w-0 flex-col gap-1">
            <span
              class="mrow__champ-name overflow-hidden text-ellipsis whitespace-nowrap font-cjk text-sm font-semibold text-foreground">
              {{ match.championName }}
            </span>
            <span class="mrow__position font-cjk text-xs text-subtle">{{ match.position }}</span>
          </div>
        </div>

        <div class="mrow__col mrow__col--kda flex w-[136px] min-w-0 flex-none flex-col gap-[3px]">
          <span class="mrow__strong tnum font-sans text-xs font-semibold text-foreground">
            {{ match.kda }}
          </span>
          <span class="mrow__muted tnum font-sans text-xs text-subtle">
            {{ match.kdaRatio }}
            <template v-if="match.killParticipation !== undefined">
              · 参团 {{ match.killParticipation }}%
            </template>
          </span>
        </div>

        <div class="mrow__col mrow__col--dmg flex w-[84px] min-w-0 flex-none flex-col gap-0.5">
          <span
            v-if="match.damage?.pct !== undefined"
            class="mrow__dmg-pct tnum font-sans text-xs font-semibold text-[var(--badge-red-fg,var(--loss))]">
            {{ match.damage.pct }}%
          </span>
          <span
            v-else
            class="mrow__dmg-pct mrow__dmg-pct--empty font-sans text-xs font-semibold text-subtle">
            —
          </span>
          <span class="mrow__dmg-value tnum font-sans text-xs text-subtle">
            {{ match.damage?.value ?? '' }}
          </span>
        </div>

        <div class="mrow__col mrow__col--cs flex w-[64px] min-w-0 flex-none flex-col gap-[3px]">
          <span class="mrow__strong tnum font-sans text-xs font-semibold text-foreground">
            {{ match.cs }}
          </span>
          <span class="mrow__muted tnum font-sans text-xs text-subtle">{{ match.csPerMin }}</span>
        </div>
      </div>

      <!-- L2：胜负 / 装备 / 徽标 -->
      <div class="mrow__l2 flex h-[28.9px] min-w-0 items-center gap-[8.9px]">
        <span
          class="mrow__result min-w-[48.9px] flex-none font-cjk text-base font-semibold"
          :class="match.win ? 'text-win' : 'text-loss'">
          {{ match.win ? '胜利' : '失败' }}
        </span>
        <span class="mrow__items flex gap-[3px]">
          <span
            v-for="(item, index) in slots"
            :key="index"
            class="mrow__item size-5 overflow-hidden rounded-[5px] bg-slot">
            <img v-if="item" :src="item" class="size-full object-cover" alt="" />
          </span>
        </span>
        <!-- 战绩列表项标签：一行最多 3 枚 + 「+2」（设计稿 第四节） -->
        <MatchRowTags
          :visible-tags="visibleTags"
          :hidden-count="hiddenTags.length"
          :hidden-text="hiddenText"
          :badges="badges"
          :tag-style="tagStyle" />
      </div>

      <!-- L3：队列 / 时长 / 相对时间 / 地图 -->
      <div class="mrow__l3 flex h-[18px] min-w-0 items-center gap-[10px]">
        <span class="mrow__queue font-cjk text-xs text-muted-foreground">{{ match.queue }}</span>
        <span class="mrow__duration tnum font-sans text-xs text-muted-foreground">
          {{ match.duration }}
        </span>
        <span class="mrow__timeago font-cjk text-xs text-subtle">{{ match.timeAgo }}</span>
        <span v-if="match.map" class="mrow__map font-cjk text-xs text-subtle">{{ match.map }}</span>
      </div>
    </div>

    <!-- Roster：整局 10 人 -->
    <MatchRowRoster :blue="rosterBlue" :red="rosterRed" />
  </div>
</template>

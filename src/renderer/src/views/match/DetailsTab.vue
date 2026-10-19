<script setup lang="ts">
/**
 * 「详尽」tab —— 设计稿 `ILtsw`（TabDetail）。
 *
 * 结构：`TableHead`（"统计项（共 N 项 · M 组）" + 10 列玩家）→ 可滚动的
 * `GroupHead`（分组名 + slug + 项数）+ 若干 `R` 行（统计项名 + 10 个数值）。
 *
 * 字段清单在 [`details-table/groups.ts`](./details-table/groups.ts)（移植自 LeagueAkari，
 * 同一套 17 组口径）；取值在 `useMatchDetail.detailPlayers`（LCU stats + SGP participant）；
 * 其中 `akariScore` 一行是我们自己按 Akari 口径算的，见 [`details-table/score.ts`](./details-table/score.ts)。
 */
import { computed, ref } from 'vue'
import AppIcon from '@renderer/components/AppIcon.vue'
import { formatDuration } from '@renderer/utils/format'
import { DETAIL_GROUPS, type DetailItem, type DetailRender } from './details-table/groups'
import type { DetailPlayer } from './types'

const props = defineProps<{
  players: DetailPlayer[]
  /** 高亮「本人」那一列 */
  mePuuid?: string
}>()

const mePuuid = computed(() => props.mePuuid ?? '')

/** 收起的组（默认全展开；设计稿的分组头是可以点开的） */
const collapsedGroups = ref<Set<string>>(new Set())

function isCollapsed(slug: string): boolean {
  return collapsedGroups.value.has(slug)
}

function toggleGroup(slug: string): void {
  const next = new Set(collapsedGroups.value)
  if (next.has(slug)) next.delete(slug)
  else next.add(slug)
  collapsedGroups.value = next
}

/** 全部收起 / 全部展开（表头右侧的按钮） */
const allCollapsed = computed(() => collapsedGroups.value.size === DETAIL_GROUPS.length)

function toggleAll(): void {
  collapsedGroups.value = allCollapsed.value ? new Set() : new Set(DETAIL_GROUPS.map((g) => g.slug))
}

const groupCount = computed(() => DETAIL_GROUPS.length)
const itemCount = computed(() => DETAIL_GROUPS.reduce((sum, group) => sum + group.items.length, 0))

const POSITION_NAMES: Record<string, string> = {
  TOP: '上单',
  JUNGLE: '打野',
  MIDDLE: '中单',
  MID: '中单',
  BOTTOM: '下路',
  BOT: '下路',
  UTILITY: '辅助',
  SUPPORT: '辅助',
  NONE: '—'
}

function numberText(value: number, digits: number): string {
  return Number.isInteger(value) && digits === 0
    ? value.toLocaleString('en-US')
    : value.toFixed(digits)
}

function formatValue(raw: unknown, render: DetailRender = 'auto', unit?: string): string {
  if (raw === null || raw === undefined || raw === '') return '—'
  const numeric = typeof raw === 'number' ? raw : Number(raw)
  const isNumeric = Number.isFinite(numeric) && !(typeof raw === 'string' && raw.trim() === '')

  switch (render) {
    case 'integer':
      return isNumeric ? `${numberText(Math.round(numeric), 0)}${unit ?? ''}` : String(raw)
    case 'float':
      return isNumeric ? `${numberText(numeric, 2)}${unit ?? ''}` : String(raw)
    case 'percentage':
      return isNumeric ? `${(numeric * 100).toFixed(1)}%` : String(raw)
    case 'game-time':
      return isNumeric ? formatDuration(numeric / 1000) : String(raw)
    case 'boolean':
      return raw === true || raw === 'true' || numeric === 1 ? '是' : '否'
    case 'position':
      return POSITION_NAMES[String(raw).toUpperCase()] ?? String(raw)
    case 'akari-score':
      return isNumeric ? numeric.toFixed(2) : String(raw)
    case 'text':
      return `${String(raw)}${unit ?? ''}`
    default:
      return isNumeric
        ? `${numberText(numeric, Number.isInteger(numeric) ? 0 : 2)}${unit ?? ''}`
        : String(raw)
  }
}

function cellValue(player: DetailPlayer, item: DetailItem): string {
  return formatValue(player.values[item.key], item.render, item.unit)
}

/** 分组圆点配色：设计稿每组一个色，这里用固定的 6 色轮转保证稳定 */
const GROUP_DOT_COLORS = [
  '#e05568',
  '#a56bff',
  '#4c8dff',
  '#35c08a',
  '#e8a93c',
  '#38bdf8'
]
function groupDotColor(index: number): string {
  return GROUP_DOT_COLORS[index % GROUP_DOT_COLORS.length]
}

/** Akari Score 是重点行，单独标一下 */
function isHighlight(item: DetailItem): boolean {
  return item.key === 'akariScore'
}
</script>

<template>
  <div class="details flex min-h-0 flex-col">
    <div
      class="details__head flex h-[31px] items-center gap-1 border-b border-border bg-panel px-[6px]">
      <span class="details__caption min-w-0 flex-none w-[178px] truncate font-cjk text-xs text-subtle">统计项（共 {{ itemCount }} 项 · {{ groupCount }} 组）</span>
      <button
        class="details__toggle-all mr-[6px] flex-none cursor-pointer rounded-[6px] border border-[#212a38] bg-[#1a2230] px-2 py-[2px] font-cjk text-xs text-muted-foreground hover:border-primary hover:text-foreground"
        type="button"
        @click="toggleAll">
        {{ allCollapsed ? '全部展开' : '全部收起' }}
      </button>
      <span
        v-for="player in players"
        :key="player.puuid"
        class="details__col flex min-w-0 flex-none w-[67px] items-center gap-[3px]"
        :class="{ 'details__col--me': player.puuid && player.puuid === mePuuid }"
        :title="player.name">
        <i
          class="details__av inline-flex size-6 flex-none items-center justify-center overflow-hidden rounded-[4px] bg-slot font-cjk text-xs text-white [&_img]:size-full [&_img]:object-cover">
          <img v-if="player.championIcon" :src="player.championIcon" alt="" />
          <span v-else>{{ player.initial }}</span>
        </i>
        <span
          class="details__name min-w-0 truncate font-cjk text-xs"
          :class="
            player.puuid && player.puuid === mePuuid
              ? 'text-accent-strong font-semibold'
              : 'text-muted-foreground'
          "
          >{{ player.name }}</span
        >
      </span>
    </div>

    <div class="details__scroll flex max-h-[320px] flex-col overflow-y-auto">
      <template v-for="(group, groupIndex) in DETAIL_GROUPS" :key="group.slug">
        <button
          class="group sticky top-0 z-[1] flex h-5 w-full flex-none cursor-pointer items-center gap-[6px] rounded-sm px-[6px] text-left"
          :class="groupIndex % 2 === 0 ? 'group--odd bg-panel' : 'group--even bg-accent'"
          type="button"
          :aria-expanded="!isCollapsed(group.slug)"
          :title="isCollapsed(group.slug) ? '展开这一组' : '收起这一组'"
          @click="toggleGroup(group.slug)">
          <AppIcon
            :name="isCollapsed(group.slug) ? 'chevron-right' : 'chevron-down'"
            :size="12"
            class="group__chev flex-none text-subtle" />
          <i
            class="group__dot size-[7px] flex-none rounded-full"
            :style="{ background: groupDotColor(groupIndex) }" />
          <span class="group__label font-cjk text-xs font-semibold text-foreground">{{ group.label }}</span>
          <span class="group__slug font-sans text-xs text-subtle">{{ group.slug }}</span>
          <span class="group__spacer flex-1" />
          <span class="group__count ml-auto font-cjk text-xs text-subtle">{{ group.items.length }} 项</span>
        </button>
        <div
          v-for="item in isCollapsed(group.slug) ? [] : group.items"
          :key="`${group.slug}-${item.key}`"
          class="row flex h-[21px] flex-none items-center gap-1 rounded-sm px-[6px] hover:bg-accent"
          :class="
            isHighlight(item)
              ? 'row--highlight bg-[color-mix(in_srgb,var(--accent-gold)_12%,transparent)]'
              : ''
          ">
          <span class="row__label min-w-0 flex-1 truncate font-cjk text-xs text-muted-foreground" :title="item.key">{{ item.label }}</span>
          <span
            v-for="player in players"
            :key="player.puuid"
            class="row__cell tnum w-[60px] flex-none truncate pr-1 text-right font-sans text-xs"
            :class="
              player.puuid && player.puuid === mePuuid
                ? 'text-accent-strong font-semibold'
                : 'text-foreground'
            ">
            {{ cellValue(player, item) }}
          </span>
        </div>
      </template>
    </div>
  </div>
</template>

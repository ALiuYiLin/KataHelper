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
  <div class="details">
    <div class="details__head">
      <span class="details__caption">统计项（共 {{ itemCount }} 项 · {{ groupCount }} 组）</span>
      <button class="details__toggle-all" type="button" @click="toggleAll">
        {{ allCollapsed ? '全部展开' : '全部收起' }}
      </button>
      <span
        v-for="player in players"
        :key="player.puuid"
        class="details__col"
        :class="{ 'details__col--me': player.puuid && player.puuid === mePuuid }"
        :title="player.name">
        <i class="details__av">
          <img v-if="player.championIcon" :src="player.championIcon" alt="" />
          <span v-else>{{ player.initial }}</span>
        </i>
        <span class="details__name">{{ player.name }}</span>
      </span>
    </div>

    <div class="details__scroll">
      <template v-for="(group, groupIndex) in DETAIL_GROUPS" :key="group.slug">
        <button
          class="group"
          :class="groupIndex % 2 === 0 ? 'group--odd' : 'group--even'"
          type="button"
          :aria-expanded="!isCollapsed(group.slug)"
          :title="isCollapsed(group.slug) ? '展开这一组' : '收起这一组'"
          @click="toggleGroup(group.slug)">
          <AppIcon
            :name="isCollapsed(group.slug) ? 'chevron-right' : 'chevron-down'"
            :size="12"
            class="group__chev" />
          <i class="group__dot" :style="{ background: groupDotColor(groupIndex) }" />
          <span class="group__label">{{ group.label }}</span>
          <span class="group__slug">{{ group.slug }}</span>
          <span class="group__spacer" />
          <span class="group__count">{{ group.items.length }} 项</span>
        </button>
        <div
          v-for="item in isCollapsed(group.slug) ? [] : group.items"
          :key="`${group.slug}-${item.key}`"
          class="row"
          :class="{ 'row--highlight': isHighlight(item) }">
          <span class="row__label" :title="item.key">{{ item.label }}</span>
          <span
            v-for="player in players"
            :key="player.puuid"
            class="row__cell tnum"
            :class="{ 'row__cell--me': player.puuid && player.puuid === mePuuid }">
            {{ cellValue(player, item) }}
          </span>
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.details {
  display: flex;
  flex-direction: column;
  min-height: 0;
}
.details__head {
  display: flex;
  align-items: center;
  gap: 4px;
  /* 设计稿 TableHead 31.1、底色 #1A2230 */
  height: 31px;
  padding: 0 6px;
  background: var(--bg-panel);
  border-bottom: 1px solid var(--border);
}
.details__caption {
  /* 设计稿统计项列固定 177.8 */
  flex: none;
  width: 178px;
  min-width: 0;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.details__toggle-all {
  flex: none;
  margin-right: 6px;
  padding: 2px 8px;
  border-radius: 6px;
  border: 1px solid #212a38;
  background: #1a2230;
  color: var(--text-secondary);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  cursor: pointer;
}

.details__toggle-all:hover {
  color: var(--text-primary);
  border-color: var(--blade);
}

.details__col {
  flex: none;
  /* 设计稿 PCol 66.7 */
  width: 67px;
  display: flex;
  align-items: center;
  gap: 3px;
  min-width: 0;
}
.details__av {
  flex: none;
  /* 设计稿表头头像 24.4 */
  width: 24px;
  height: 24px;
  border-radius: 4px;
  overflow: hidden;
  background: var(--slot);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: #fff;
}
.details__av img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.details__name {
  min-width: 0;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.details__col--me .details__name {
  color: var(--blade-strong);
  font-weight: 600;
}

.details__scroll {
  display: flex;
  flex-direction: column;
  max-height: 320px;
  overflow-y: auto;
}
.group {
  display: flex;
  width: 100%;
  border: none;
  text-align: left;
  font: inherit;
  color: inherit;
  cursor: pointer;
  /* 关键：滚动容器是纵向 flex，不加 flex:none 会被压缩（实测 20px 被压成 18.2） */
  flex: none;
  align-items: center;
  gap: 6px;
  /* 设计稿 GroupHead 高 20、无外边距 */
  height: 20px;
  padding: 0 6px;
  padding: 0 6px;
  background: var(--bg-elevated);
  border-radius: var(--r-sm);
  position: sticky;
  top: 0;
  z-index: 1;
}
.group--odd {
  background: var(--bg-panel);
}
.group--even {
  background: var(--bg-hover);
}
.group__chev {
  flex: none;
  color: var(--text-muted);
}
.group__dot {
  flex: none;
  width: 7px;
  height: 7px;
  border-radius: 50%;
}
.group__spacer {
  flex: 1;
}
.group__label {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-primary);
}
.group__slug {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.group__count {
  margin-left: auto;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.row {
  display: flex;
  flex: none;
  align-items: center;
  gap: 4px;
  /* 设计稿数据行高 21.1 */
  height: 21px;
  padding: 0 6px;
  border-radius: var(--r-sm);
}
.row:hover {
  background: var(--bg-hover);
}
.row--highlight {
  background: color-mix(in srgb, var(--accent-gold) 12%, transparent);
}
.row__label {
  flex: 1;
  min-width: 0;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.row__cell {
  flex: none;
  width: 60px;
  text-align: right;
  padding-right: 4px;
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.row__cell--me {
  color: var(--blade-strong);
  font-weight: 600;
}
</style>

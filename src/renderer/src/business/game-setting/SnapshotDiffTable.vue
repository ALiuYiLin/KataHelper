<script setup lang="ts">
/**
 * 快照详情的「当前 vs 快照」对比表（设计稿 `fAd8B` Panel 3 的表格区）。
 *
 * 逻辑：把后端返回的扁平差异（section.key / from / to）整理成
 * **分组 → 项目行**，并按设计稿：
 * - `General.Width` + `General.Height` 合并成一行「分辨率」
 * - 键名走 `@renderer/common/lol-settings` 的中文表，热键走 `keybindLabel`
 * - 值做本地化（开关 / 画质 / 百分比 / 小数），翻译后相同的不算差异
 * - **重要项**直接列；其余折叠成「其他 N 项差异」
 *
 * 样式全部工具类化（原来 101 行 scoped CSS）：三列栅格 `1fr 190 150`、列间距 9；
 * 分组标题 pt 9 / pb 3、项目行 py 3；圆点 4px（强调色 / 折叠区用 --text-muted）。
 */
import { computed, ref } from 'vue'
import {
  IMPORTANT_ORDER,
  gameSettingLabel,
  keybindLabel,
  sectionLabel
} from '@renderer/common/lol-settings'
import type { DiffSample } from './types'

const props = defineProps<{
  samples: DiffSample[]
  count: number
  accountLabel: string
}>()

interface DetailRow {
  key: string
  label: string
  from: string
  to: string
}

const GROUP_OF_SECTION: Record<string, string> = {
  General: '视频',
  Performance: '视频',
  Highlights: '视频',
  GameEvents: '按键映射',
  HUDEvents: '按键映射',
  Quickbinds: '按键映射',
  ShopEvents: '按键映射',
  WASD: '按键映射',
  PracticeToolEvents: '按键映射',
  HUD: 'HUD',
  TFTHUD: 'HUD',
  FloatingText: 'HUD',
  LossOfControl: 'HUD',
  Accessibility: 'HUD',
  ColorPalette: 'HUD',
  Volume: '音频',
  Voice: '音频',
  Chat: '聊天',
  TFTChat: '聊天',
  ItemShop: '聊天',
  Replay: '其他'
}

function sampleOf(section: string, key: string): DiffSample | undefined {
  return props.samples.find((each) => each.section === section && each.key === key)
}

/** 无专门翻译时的归一化：true/false → 1/0、float32 噪声取 3 位小数 */
function normalizeGeneric(raw: string): string {
  const text = raw.trim()
  if (text === 'true') return '1'
  if (text === 'false') return '0'
  const value = Number(text)
  if (Number.isFinite(value) && text !== '') return String(Math.round(value * 1000) / 1000)
  return text
}

const groupedDiff = computed(() => {
  const groups = new Map<string, DetailRow[]>()
  const push = (group: string, row: DetailRow): void => {
    const list = groups.get(group) ?? []
    list.push(row)
    groups.set(group, list)
  }

  const width = sampleOf('General', 'Width')
  const height = sampleOf('General', 'Height')
  const merged = Boolean(width && height)
  if (width && height) {
    push('视频', {
      key: 'General.Resolution',
      label: '分辨率',
      from: `${width.from ?? '?'}×${height.from ?? '?'}`,
      to: `${width.to}×${height.to}`
    })
  }

  for (const sample of props.samples) {
    if (
      merged &&
      sample.section === 'General' &&
      (sample.key === 'Width' || sample.key === 'Height')
    ) {
      continue
    }
    const group = GROUP_OF_SECTION[sample.section] ?? '其他'
    const meta = gameSettingLabel(sample.section, sample.key)
    const label =
      meta?.label ??
      (sample.section === 'GameEvents'
        ? keybindLabel(sample.key)
        : `${sectionLabel(sample.section)} · ${sample.key}`)
    const translate = meta?.value
    const fromText =
      sample.from === null
        ? '（无）'
        : translate
          ? translate(sample.from)
          : normalizeGeneric(sample.from)
    const toText = translate ? translate(sample.to) : normalizeGeneric(sample.to)
    if (fromText === toText) continue
    push(group, { key: `${sample.section}.${sample.key}`, label, from: fromText, to: toText })
  }

  const order = ['视频', '按键映射', 'HUD', '音频', '聊天', '其他']
  return order
    .filter((name) => groups.has(name))
    .map((name) => ({ name, rows: groups.get(name) ?? [] }))
})

const importantRows = computed<DetailRow[]>(() => {
  const all = groupedDiff.value.flatMap((group) => group.rows)
  const byKey = new Map(all.map((row) => [row.key, row]))
  const picked: DetailRow[] = []
  for (const key of IMPORTANT_ORDER) {
    const row = byKey.get(key)
    if (row) {
      picked.push(row)
      byKey.delete(key)
    }
  }
  return picked
})

const otherRows = computed<DetailRow[]>(() => {
  const important = new Set(importantRows.value.map((row) => row.key))
  return groupedDiff.value.flatMap((group) => group.rows.filter((row) => !important.has(row.key)))
})

const showOthers = ref(false)

const GRID = 'grid grid-cols-[minmax(0,1fr)_190px_150px] items-center gap-[9px]'
const ELLIPSIS = 'overflow-hidden text-ellipsis whitespace-nowrap'
</script>

<template>
  <p v-if="count === 0" class="empty mt-3 font-cjk text-xs text-subtle">
    当前设置与该快照一致，没有需要高亮的差异。
  </p>
  <template v-else>
    <div class="thead py-[7px]" :class="GRID">
      <span class="h h--item font-cjk text-xs text-subtle" :class="ELLIPSIS">项目</span>
      <span class="h h--cur font-cjk text-xs text-subtle" :class="ELLIPSIS">
        当前（{{ accountLabel }}）
      </span>
      <span class="h h--snap font-cjk text-xs text-subtle" :class="ELLIPSIS">快照</span>
    </div>

    <div v-for="row in importantRows" :key="row.key" class="row py-[3px]" :class="GRID">
      <span class="k flex min-w-0 items-center gap-1">
        <span class="dot size-1 flex-none rounded-full bg-primary" />
        <span class="label font-cjk text-xs text-muted-foreground" :class="ELLIPSIS">
          {{ row.label }}
        </span>
      </span>
      <span class="cur text-xs text-subtle" :class="ELLIPSIS">{{ row.from }}</span>
      <span class="snap text-xs font-semibold text-foreground" :class="ELLIPSIS">{{ row.to }}</span>
    </div>

    <template v-if="otherRows.length">
      <button
        class="more mt-[10px] self-start rounded-[6px] border border-border bg-elevated px-[10px] py-1 font-cjk text-xs text-muted-foreground hover:border-border-strong hover:text-foreground"
        type="button"
        @click="showOthers = !showOthers">
        {{ showOthers ? '收起其他差异' : `其他 ${otherRows.length} 项差异` }}
      </button>
      <template v-if="showOthers">
        <template v-for="group in groupedDiff" :key="`o-${group.name}`">
          <template v-if="group.rows.some((row) => otherRows.includes(row))">
            <div class="group flex items-center gap-[7px] pt-[9px] pb-[3px]">
              <span class="group__name font-cjk text-xs font-bold text-muted-foreground">
                {{ group.name }}
              </span>
              <span class="group__line h-px flex-1 bg-border" />
            </div>
            <div
              v-for="row in group.rows.filter((each) => otherRows.includes(each))"
              :key="`oo-${row.key}`"
              class="row py-[3px]"
              :class="GRID">
              <span class="k flex min-w-0 items-center gap-1">
                <span class="dot dot--dim size-1 flex-none rounded-full bg-subtle" />
                <span class="label font-cjk text-xs text-muted-foreground" :class="ELLIPSIS">
                  {{ row.label }}
                </span>
              </span>
              <span class="cur text-xs text-subtle" :class="ELLIPSIS">{{ row.from }}</span>
              <span class="snap text-xs font-semibold text-foreground" :class="ELLIPSIS">
                {{ row.to }}
              </span>
            </div>
          </template>
        </template>
      </template>
    </template>
  </template>
</template>

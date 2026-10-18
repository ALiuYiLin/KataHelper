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
</script>

<template>
  <p v-if="count === 0" class="empty">当前设置与该快照一致，没有需要高亮的差异。</p>
  <template v-else>
    <div class="thead">
      <span class="h h--item">项目</span>
      <span class="h h--cur">当前（{{ accountLabel }}）</span>
      <span class="h h--snap">快照</span>
    </div>

    <div v-for="row in importantRows" :key="row.key" class="row">
      <span class="k">
        <span class="dot" />
        <span class="label">{{ row.label }}</span>
      </span>
      <span class="cur">{{ row.from }}</span>
      <span class="snap">{{ row.to }}</span>
    </div>

    <template v-if="otherRows.length">
      <button class="more" type="button" @click="showOthers = !showOthers">
        {{ showOthers ? '收起其他差异' : `其他 ${otherRows.length} 项差异` }}
      </button>
      <template v-if="showOthers">
        <template v-for="group in groupedDiff" :key="`o-${group.name}`">
          <template v-if="group.rows.some((row) => otherRows.includes(row))">
            <div class="group">
              <span class="group__name">{{ group.name }}</span>
              <span class="group__line" />
            </div>
            <div
              v-for="row in group.rows.filter((each) => otherRows.includes(each))"
              :key="`oo-${row.key}`"
              class="row">
              <span class="k">
                <span class="dot dot--dim" />
                <span class="label">{{ row.label }}</span>
              </span>
              <span class="cur">{{ row.from }}</span>
              <span class="snap">{{ row.to }}</span>
            </div>
          </template>
        </template>
      </template>
    </template>
  </template>
</template>

<style scoped>
.thead,
.row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 190px 150px;
  gap: 9px;
  align-items: center;
}
.thead {
  padding: 7px 0;
}
.h {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.group {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 9px 0 3px;
}
.group__name {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 700;
  color: var(--text-secondary);
}
.group__line {
  flex: 1;
  height: 1px;
  background: var(--border);
}
.row {
  padding: 3px 0;
}
.k {
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
}
.dot {
  flex: none;
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: var(--accent);
}
.dot--dim {
  background: var(--text-muted);
}
.label {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cur {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.snap {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.more {
  align-self: flex-start;
  margin-top: 10px;
  padding: 4px 10px;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: var(--bg-elevated);
  color: var(--text-secondary);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  cursor: pointer;
}
.more:hover {
  border-color: var(--border-strong);
  color: var(--text-primary);
}
.empty {
  margin: 12px 0 0;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
</style>

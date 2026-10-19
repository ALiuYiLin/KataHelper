<script setup lang="ts">
/**
 * 事件时间轴（设计稿 `z56QY8`：对局展开 · 事件）。
 *
 * 结构照设计稿逐层还原：
 * - `Anchor`：顶部「00:00:000 / 开始游戏」胶囊
 * - `Event`：`Rail`（竖线 + 圆点）→ `Time`（02:14:320）→ `Body`：
 *   击杀者头像 → 助攻头像（20px，最多 4 个）→ `KillChip`（击杀 / 击杀 敌方）
 *   → 受害者头像 → 名字 / 「→ 受害者」→ 弹性空隙 → `Tags`
 *
 * 数据全部来自 `GET /lol-match-history/v1/game-timelines/{gameId}` 的事件流
 * （CHAMPION_KILL / ELITE_MONSTER_KILL / BUILDING_KILL），阵营由 killerId 或
 * BUILDING_KILL 的反向 teamId 推算。
 *
 * 设计稿每条事件右侧还有「伤害明细」「查看位置」两个 tag —— 这两项在我们现有的
 * 数据源里**没有对应接口**（LCU 不提供单次击杀的伤害明细，也没有位置坐标），
 * 按项目约定（不编数据）不渲染，等有数据源再补。
 *
 * 样式全部工具类化（原来 611 行 scoped CSS）。三处要点：
 * - 阵营色不再用 `.ev--win .ev__dot` 这种后代选择器：圆点 / 胶囊 / tag 各自按 `row.tone`
 *   二选一给色 —— 同属性的两条工具类并列时谁赢由 CSS 顺序决定，不随 class 顺序；
 * - `.ev__tag` 的度量（2/8 padding、6 圆角、13px 600）同时作用在 `<span>` 与两个 `<button>` 上，
 *   三处都得挂，漏掉按钮会退回浏览器默认样式（实测整行 tag 右移 24px）；
 * - 地图缩略图的位置/缩放写的是 `[transform:scale(0.39)]`（v4 的 `scale-*` 走独立 `scale` 属性，
 *   与原 CSS 的 `transform` 不是同一套计算值）。
 */
import { ref } from 'vue'
import AppIcon from '@renderer/components/AppIcon.vue'
import { useChampionStore } from '@renderer/store/champion'
import { getSpellMetaByName, getSpellMetaBySlot, primeAbilityIcons } from '@renderer/utils/abilityIcon'
import { getItemIcon, getItemName, primeItemNames } from '@renderer/utils/itemNames'
import { useGameStore } from '@renderer/store/game'
import mapUrl from '@renderer/assets/maps/map11.png'
import type { EventActor, EventRow } from './types'

withDefaults(
  defineProps<{
    events: EventRow[]
    /** 只显示前 N 条（概览卡高度有限） */
    limit?: number
    /** 超出时内部滚动（时间线 Tab 用） */
    scroll?: boolean
  }>(),
  { limit: 0, scroll: false }
)

function shown(events: EventRow[], limit: number): EventRow[] {
  return limit > 0 ? events.slice(0, limit) : events
}

/** 击杀标签的文案：敌我通杀时用「击杀」，反向击杀也标出来（设计稿只有「击杀」一种） */
function killChipText(row: EventRow): string {
  if (row.tone === 'loss') return '阵亡'
  return '击杀'
}

/** 助攻头像最多 4 个（LCU 的 assistingParticipantIds 实测 0~4 个） */
function assistIcons(row: EventRow): EventActor[] {
  return (row.assists ?? []).slice(0, 4)
}

/** 非击杀事件（中立资源 / 建筑）用一句话 + 阵营点表示 */
function isPlainEvent(row: EventRow): boolean {
  return !row.killer && !row.victim
}

/* ---------------- 伤害明细 / 查看位置 ---------------- */

/** 当前展开伤害明细的行（同一次只开一条） */
const openDamage = ref<number | null>(null)
/** 当前展开地图的行 */
const openPosition = ref<number | null>(null)

const championStore = useChampionStore()
const gameStore = useGameStore()

/** championId → DDragon 别名（如 145 → Kaisa），构建 tab 也是这么换算的 */
function championAlias(championId: number): string {
  const champions = (championStore.champions ?? {}) as Record<string, { key?: string; id?: string }>
  const hit = Object.values(champions).find((item) => String(item.key) === String(championId))
  return hit?.id ?? ''
}

/**
 * 技能 meta 缓存：`${championId}:${spellName}` → { icon, name }。
 * 展开时按需预热（只拉当前这一条用到的英雄），和构建 tab 同一套 DDragon 详情。
 */
const spellMeta = ref<Record<string, { icon: string; name: string }>>({})

/** 召唤师技能（点燃等）：SGP 里是 `summonerdot` 这种名字，走 DDragon 的 summoner.json */
function summonerSpellMeta(spellName: string): { icon: string; name: string } {
  const target = spellName.toLowerCase()
  const summoners = (gameStore.summoner?.data ?? {}) as Record<
    string,
    { name?: string; image?: { full?: string } }
  >
  for (const [id, spell] of Object.entries(summoners)) {
    if (id.toLowerCase() !== target) continue
    return {
      icon: spell.image?.full ? `https://ddragon.leagueoflegends.com/cdn/${gameStore.version}/img/spell/${spell.image.full}` : '',
      name: spell.name ?? spellName
    }
  }
  return { icon: '', name: '' }
}

/** 技能槽位 → Q/W/E/R 的显示名 */
const SLOT_NAMES = ['Q', 'W', 'E', 'R']

/**
 * 伤害来源的显示名/图标，按可靠性从高到低兜底：
 * 1) DDragon 有对应技能/被动 → 图标 + 中文名
 * 2) 普攻（SGP 的 basic 标记 / spellSlot 63 / 名字带 basicattack）
 * 3) DDragon 没收录但有槽位 → 用 Q/W/E/R 让用户知道是哪个键
 * 4) 没有 spellName：SGP 对「装备 / 持续性来源」不给名字，如实标「装备伤害」
 * 5) 都没有 → 原始 spellName
 */
/** 非英雄单位的中文名（SGP 的 name 是内部代号） */
const UNIT_NAMES: Record<string, string> = {
  baron: '大龙',
  herald: '峡谷先锋',
  dragon: '小龙',
  horde: '虚灵',
  gromp: '石甲虫',
  blue: '蓝 buff',
  red: '红 buff',
  razorbeak: '魔沼蛙',
  krug: '石甲虫',
  wolf: '狼',
  scuttle: '河蟹'
}

/** 把小兵/野怪/建筑的内部名换成中文；认不出就回退成来源大类 */
function unitLabel(kind: string, sourceName: string): string {
  const lower = (sourceName || '').toLowerCase()
  if (kind === 'turret') return '防御塔'
  for (const [key, label] of Object.entries(UNIT_NAMES)) {
    if (lower.includes(key)) return label
  }
  if (kind === 'minion') return '小兵'
  if (kind === 'monster') return '野怪'
  return '未知单位'
}

/**
 * 伤害来源的显示名/图标，按 SGP 给出的信号分类（规则见 `DamageSourceKind`）：
 * 装备（`6631active` → 装备 id）→ 召唤师技能 → 小兵/野怪/防御塔 → 普攻 → 技能 → 其它
 */
function hitDisplay(hit: {
  championId: number
  spellName: string
  championIcon?: string
  slot?: number
  basic?: boolean
  kind?: string
  itemId?: number
  sourceName?: string
}): { icon: string; name: string; glyph?: string } {
  // 1) 装备：spellName 是「装备 id + active」，直接取 DDragon 装备图标
  if (hit.kind === 'item' && hit.itemId) {
    // spellName 就是「装备 id + active」，图标和名字都能直接对上
    const itemName = getItemName(hit.itemId)
    return { icon: getItemIcon(hit.itemId), name: itemName || '装备' }
  }
  // 2) 召唤师技能（summonerdot / summonersnowball / summonersmite…）
  if (hit.kind === 'summoner') {
    const meta = hitMeta(hit)
    return meta.icon ? meta : { icon: '', name: '召唤师技能' }
  }
  // 3) 小兵 / 野怪 / 防御塔：用中文单位名
  if (hit.kind === 'minion' || hit.kind === 'monster' || hit.kind === 'turret') {
    // 官方没有这三类的图标，用自绘 sprite（assets/icons/common/{minion,monster,turret}.svg）
    return { icon: '', name: unitLabel(hit.kind, hit.sourceName ?? ''), glyph: hit.kind }
  }
  // 4) 普攻
  if (hit.kind === 'basic' || hit.basic === true || hit.slot === 63) {
    return { icon: '', name: '普攻', glyph: 'basicattack' }
  }
  // 5) 技能：DDragon 有就中文名，没有就用 Q/W/E/R
  const meta = hitMeta(hit)
  if (meta.icon) return meta
  // DDragon 的 spells[].id 与 SGP 的技能名偶有出入（如 xerathrmissilewrapper），
  // 但槽位可靠：名字以英雄别名开头 + 槽位 0..3 → 用槽位图标兜底
  if (typeof hit.slot === 'number' && hit.slot >= 0 && hit.slot <= 3) {
    const alias = championAlias(hit.championId)
    const bySlot = alias ? getSpellMetaBySlot(alias, hit.slot) : { icon: '', name: '' }
    if (bySlot.icon && hit.spellName.toLowerCase().startsWith(alias.toLowerCase().slice(0, 4))) {
      return { icon: bySlot.icon, name: bySlot.name || `${SLOT_NAMES[hit.slot]} 技能` }
    }
    return { icon: '', name: `${SLOT_NAMES[hit.slot]} 技能` }
  }
  // 6) 其它（多为装备/符文的持续特效，SGP 不给名字）
  if (!hit.spellName) return { icon: '', name: '其它来源' }
  return { icon: '', name: hit.spellName }
}

function hitMeta(hit: { championId: number; spellName: string }): { icon: string; name: string } {
  const key = `${hit.championId}:${hit.spellName}`
  const cached = spellMeta.value[key]
  if (cached) return cached
  // 召唤师技能（summoner* 前缀）单独查，其余等预取
  if (hit.spellName.startsWith('summoner')) {
    const meta = summonerSpellMeta(hit.spellName)
    if (meta.icon) return meta
  }
  return { icon: '', name: '' }
}

/** 展开某行的伤害明细时，把它用到的英雄技能 meta 预取一遍 */
async function primeDamageIcons(row: EventRow): Promise<void> {
  const hits = row.damage?.hits ?? []
  const keys = new Set(hits.map((hit) => `${hit.championId}:${hit.spellName}`))
  for (const key of keys) {
    const [championIdText, spellName] = key.split(':')
    const alias = championAlias(Number(championIdText))
    if (!alias || !spellName || spellName.startsWith('summoner')) continue
    await primeAbilityIcons(alias)
    const meta = getSpellMetaByName(alias, spellName)
    if (meta.icon) spellMeta.value = { ...spellMeta.value, [key]: meta }
  }
}

/** 伤害类型 → 圆点颜色（设计稿：物理 #E05568 / 魔法 #4C8DFF / 真实 #F1F5F9） */
const TYPE_COLOR: Record<string, string> = {
  physical: '#e05568',
  magic: '#4c8dff',
  true: '#f1f5f9'
}

function percentOf(part: number, total: number): string {
  if (!total) return '0%'
  return `${Math.round((part / total) * 100)}%`
}

function toggleDamage(index: number, row: EventRow): void {
  openDamage.value = openDamage.value === index ? null : index
  if (openDamage.value === index) {
    void primeDamageIcons(row)
    // 装备名与技能图标一样要预热（弹层里显示「挺进破坏者」而不是「装备」）
    void primeItemNames()
  }
}

function togglePosition(index: number): void {
  openPosition.value = openPosition.value === index ? null : index
}

/**
 * 峡谷世界坐标 → 地图图片像素（map11.png 是 512×512）。
 * 世界坐标 y 向上、图片 y 向下，所以要翻一下。
 * 校验：蓝方基地 ≈(400,400) → 左下；红方 ≈(14000,14000) → 右上。
 */
function mapPoint(position: { x: number; y: number }): { left: string; top: string } {
  const size = 512
  const world = 15000
  const px = Math.min(Math.max(position.x / world, 0), 1) * size
  const py = (1 - Math.min(Math.max(position.y / world, 0), 1)) * size
  return { left: `${px}px`, top: `${py}px` }
}

/** 伤害构成条三段宽度（百分比） */
function damageSegments(row: EventRow): { physical: number; magic: number; trueDamage: number } {
  const damage = row.damage
  if (!damage || !damage.total) return { physical: 0, magic: 0, trueDamage: 0 }
  return {
    physical: (damage.physical / damage.total) * 100,
    magic: (damage.magic / damage.total) * 100,
    trueDamage: (damage.trueDamage / damage.total) * 100
  }
}
</script>

<template>
  <div class="events flex min-h-0 flex-col" :class="scroll ? 'events--scroll overflow-auto' : ''">
    <!-- Anchor：设计稿顶部「00:00:000 · 开始游戏」 -->
    <div class="ev ev--anchor flex h-[44px] items-center">
      <span class="ev__rail relative h-full w-[29px] flex-none">
        <i class="ev__line absolute top-0 left-[13px] h-full w-[2px] bg-border" />
      </span>
      <span class="ev__time tnum w-[87px] flex-none font-sans text-xs text-subtle">00:00:000</span>
      <span class="ev__pill inline-flex items-center gap-2 rounded-lg border border-border bg-panel px-[10px] py-[2px]">
        <span class="ev__pill-icon inline-flex text-win"><AppIcon name="play" :size="13" /></span>
        <span class="ev__pill-text font-cjk text-sm font-semibold text-foreground">开始游戏</span>
      </span>
    </div>

    <div v-for="(row, index) in shown(events, limit)" :key="`${row.time}-${index}`" class="ev-wrap flex flex-col">
      <div class="ev flex h-[49px] items-center" :class="[`ev--${row.tone}`]">
      <!-- Rail：2px 竖线 + 圆点 -->
      <span class="ev__rail relative h-full w-[29px] flex-none">
        <i class="ev__line absolute top-0 left-[13px] h-full w-[2px] bg-border" />
        <i
          class="ev__dot absolute top-1/2 left-[10px] -mt-[4px] size-[9px] rounded-full shadow-[0_0_0_2px_var(--bg-elevated)]"
          :class="row.tone === 'win' ? 'bg-win' : row.tone === 'loss' ? 'bg-loss' : 'bg-subtle'" />
      </span>

      <span class="ev__time tnum w-[87px] flex-none font-sans text-xs text-subtle">{{ row.time }}</span>

      <!-- 击杀：击杀者 → 助攻 → chip → 受害者 → 名字 -->
      <span v-if="!isPlainEvent(row)" class="ev__body flex min-w-0 items-center gap-3">
        <i v-if="row.killer" class="ev__av inline-flex size-9 flex-none items-center justify-center overflow-hidden rounded-[9px] bg-slot font-sans text-xs text-muted-foreground [&_img]:size-full [&_img]:object-cover" :title="row.killer.name">
          <img v-if="row.killer.championIcon" :src="row.killer.championIcon" alt="" />
          <span v-else>{{ row.killer.initial }}</span>
        </i>
        <span v-if="assistIcons(row).length" class="ev__assists inline-flex items-center gap-[2px]">
          <i
            v-for="assist in assistIcons(row)"
            :key="assist.participantId"
            class="ev__av ev__av--assist inline-flex size-5 flex-none items-center justify-center overflow-hidden rounded-full bg-slot font-sans text-[10px] text-muted-foreground [&_img]:size-full [&_img]:object-cover"
            :title="assist.name">
            <img v-if="assist.championIcon" :src="assist.championIcon" alt="" />
            <span v-else>{{ assist.initial }}</span>
          </i>
        </span>
        <span class="ev__chip flex-none rounded-lg px-2 py-[2px] font-cjk text-xs font-semibold" :class="row.tone === 'win' ? 'ev__chip--win bg-win-soft text-win' : row.tone === 'loss' ? 'ev__chip--loss bg-loss-soft text-loss' : 'ev__chip--muted bg-accent text-muted-foreground'">{{ killChipText(row) }}</span>
        <i v-if="row.victim" class="ev__av inline-flex size-9 flex-none items-center justify-center overflow-hidden rounded-[9px] bg-slot font-sans text-xs text-muted-foreground [&_img]:size-full [&_img]:object-cover" :title="row.victim.name">
          <img v-if="row.victim.championIcon" :src="row.victim.championIcon" alt="" />
          <span v-else>{{ row.victim.initial }}</span>
        </i>
        <span class="ev__names flex min-w-0 flex-col gap-px">
          <span class="ev__name truncate font-cjk text-sm font-semibold text-foreground">{{ row.killer?.name || row.text }}</span>
          <span v-if="row.victim" class="ev__victim truncate font-cjk text-xs text-subtle">→ {{ row.victim.name }}</span>
        </span>
      </span>

      <!-- 中立资源 / 建筑：只有一句话 -->
      <span v-else class="ev__body ev__body--plain flex min-w-0 items-center gap-0">
        <span class="ev__plain font-cjk text-xs text-muted-foreground">{{ row.text }}</span>
      </span>

      <span class="ev__spacer min-w-2 flex-1" />

      <span class="ev__tags inline-flex flex-none items-center gap-2">
        <span
          v-for="tag in row.tags ?? []"
          :key="tag"
          class="ev__tag rounded-[6px] px-2 py-[2px] font-cjk text-xs font-semibold"
          :class="tag === '一血' || tag === '团灭' ? 'ev__tag--gold bg-[#e8a93c1f] text-gold' : 'ev__tag--hot bg-loss-soft text-loss'">
          {{ tag }}
        </span>
        <button
          v-if="row.damage"
          class="ev__tag ev__damage-tag inline-flex cursor-pointer items-center gap-1 rounded-[6px] border-0 px-2 py-[2px] font-cjk text-xs font-semibold text-win"
          :class="openDamage === index ? 'ev__damage-tag--on bg-[rgba(53,192,138,0.2)]' : 'bg-[rgba(53,192,138,0.08)]'"
          type="button"
          @click="toggleDamage(index, row)">
          <AppIcon name="swords" :size="12" />
          伤害明细
        </button>
        <button
          v-if="row.position"
          class="ev__tag ev__pos-tag inline-flex cursor-pointer items-center gap-1 rounded-[6px] border bg-elevated px-2 py-[2px] font-cjk text-xs font-semibold"
          :class="openPosition === index ? 'ev__pos-tag--on border-primary text-foreground' : 'border-border text-muted-foreground'"
          type="button"
          @click="togglePosition(index)">
          <AppIcon name="map-pin" :size="12" />
          查看位置
        </button>
      </span>
    </div>

    <!-- 伤害明细（设计稿 f8EI4S）：Head / Target / 构成条 / 每人一组（组内按技能拆行）/ 类型汇总 -->
    <div v-if="row.damage && openDamage === index" class="dmgpop mt-[6px] mr-0 mb-[8px] ml-[116px] flex w-[400px] flex-col gap-[6.7px] rounded-[11.1px] border border-[#212a38] bg-[#141a25] p-[11.1px]">
      <header class="dmgpop__head flex items-center gap-[6.7px]">
        <AppIcon name="swords" :size="13" class="dmgpop__icon text-[#ff3b2f]" />
        <span class="dmgpop__title font-cjk text-sm font-bold text-foreground">伤害明细</span>
        <span class="dmgpop__spacer flex-1" />
        <span class="dmgpop__time tnum font-sans text-xs text-subtle">{{ row.time }}</span>
      </header>

      <div class="dmgpop__target flex items-center gap-[4.4px]">
        <i class="dmgpop__av inline-flex size-[22px] flex-none items-center justify-center overflow-hidden rounded-full bg-slot text-[10px] text-muted-foreground [&_img]:size-full [&_img]:object-cover"><img v-if="row.killer?.championIcon" :src="row.killer.championIcon" alt="" /><span v-else>{{ row.killer?.initial }}</span></i>
        <span class="dmgpop__tname font-cjk text-xs font-semibold text-foreground">{{ row.killer?.name }}</span>
        <AppIcon name="arrow-right" :size="12" class="dmgpop__arrow text-subtle" />
        <i class="dmgpop__av inline-flex size-[22px] flex-none items-center justify-center overflow-hidden rounded-full bg-slot text-[10px] text-muted-foreground [&_img]:size-full [&_img]:object-cover"><img v-if="row.victim?.championIcon" :src="row.victim.championIcon" alt="" /><span v-else>{{ row.victim?.initial }}</span></i>
        <span class="dmgpop__tname font-cjk text-xs font-semibold text-foreground">{{ row.victim?.name }}</span>
        <span class="dmgpop__spacer flex-1" />
        <span class="dmgpop__total tnum font-sans text-sm font-bold text-foreground">{{ row.damage.total.toLocaleString('en-US') }}</span>
      </div>

      <div class="dmgpop__bar flex h-2 overflow-hidden rounded-[3px] bg-[#222c3c]">
        <i class="dmgpop__seg h-full" :style="{ width: `${damageSegments(row).physical}%`, background: '#e05568' }" />
        <i class="dmgpop__seg h-full" :style="{ width: `${damageSegments(row).magic}%`, background: '#4c8dff' }" />
        <i class="dmgpop__seg h-full" :style="{ width: `${damageSegments(row).trueDamage}%`, background: '#f1f5f9' }" />
      </div>

      <div v-for="group in row.damage.groups" :key="group.participantId" class="dmgpop__group flex flex-col gap-[4.4px] pt-[3.3px]">
        <div class="dmgpop__grow flex items-center gap-[4.4px]">
          <i class="dmgpop__av inline-flex size-[22px] flex-none items-center justify-center overflow-hidden rounded-full bg-slot text-[10px] text-muted-foreground [&_img]:size-full [&_img]:object-cover"><img v-if="group.championIcon" :src="group.championIcon" alt="" /><span v-else>{{ group.name.slice(0, 1) }}</span></i>
          <span class="dmgpop__gname flex-1 font-cjk text-xs font-semibold text-muted-foreground">{{ group.name }}</span>
          <span class="dmgpop__gval tnum font-sans text-xs font-semibold text-foreground">{{ group.total.toLocaleString('en-US') }}</span>
          <span class="dmgpop__gpct tnum w-[34px] text-right font-sans text-xs text-subtle">{{ group.percent }}%</span>
        </div>
        <div v-for="hit in group.hits" :key="`${hit.participantId}-${hit.spellName}`" class="dmgpop__skill flex items-center gap-[6.7px] pl-[13.3px]">
          <i class="dmgpop__sicon size-[17.8px] flex-none overflow-hidden rounded-[6px] bg-slot [&_img]:size-full [&_img]:object-cover">
            <img v-if="hitDisplay(hit).icon" :src="hitDisplay(hit).icon" alt="" />
            <svg v-else-if="hitDisplay(hit).glyph" class="dmgpop__sicon-glyph size-full fill-none stroke-subtle stroke-2 p-[2px] [stroke-linecap:round] [stroke-linejoin:round]" viewBox="0 0 24 24">
              <use :href="`#icon-common-${hitDisplay(hit).glyph}`" />
            </svg>
          </i>
          <span class="dmgpop__sname flex-1 truncate font-cjk text-xs text-subtle" :title="hit.spellName ? hitDisplay(hit).name : 'SGP 未提供来源名（这类条目通常是装备或持续性伤害特效，实测常混合物理/魔法/真实三种）'">{{ hitDisplay(hit).name }}</span>
          <i class="dmgpop__tdot size-[5.3px] flex-none rounded-full" :style="{ background: TYPE_COLOR[hit.type] }" />
          <span class="dmgpop__sval tnum font-sans text-xs text-muted-foreground">{{ hit.total.toLocaleString('en-US') }}</span>
          <span class="dmgpop__spct tnum w-[34px] text-right font-sans text-xs text-subtle">{{ percentOf(hit.total, row.damage.total) }}</span>
        </div>
      </div>

      <div class="dmgpop__divider h-[1.1px] bg-[#212a38]" />
      <div class="dmgpop__types flex items-center gap-[4.4px]">
        <span class="dmgpop__chip inline-flex items-center gap-[3.3px] rounded-[6px] bg-[#1a2230] px-[6.7px] py-[3.3px] font-cjk text-xs text-subtle"><i class="dmgpop__tdot size-[5.3px] flex-none rounded-full" style="background: #e05568" />物理 {{ percentOf(row.damage.physical, row.damage.total) }}</span>
        <span class="dmgpop__chip inline-flex items-center gap-[3.3px] rounded-[6px] bg-[#1a2230] px-[6.7px] py-[3.3px] font-cjk text-xs text-subtle"><i class="dmgpop__tdot size-[5.3px] flex-none rounded-full" style="background: #4c8dff" />魔法 {{ percentOf(row.damage.magic, row.damage.total) }}</span>
        <span class="dmgpop__chip inline-flex items-center gap-[3.3px] rounded-[6px] bg-[#1a2230] px-[6.7px] py-[3.3px] font-cjk text-xs text-subtle"><i class="dmgpop__tdot size-[5.3px] flex-none rounded-full" style="background: #f1f5f9" />真实 {{ percentOf(row.damage.trueDamage, row.damage.total) }}</span>
      </div>
    </div>

    <!-- 查看位置：地图 + 事件点 -->
    <div v-if="row.position && openPosition === index" class="ev-detail ev-detail--map ml-[116px] flex items-center gap-[10px] rounded-sm border border-[#212a38] bg-panel px-[10px] py-2">
      <div class="ev-map relative size-[200px] flex-none overflow-hidden rounded-[6px]">
        <img :src="mapUrl" alt="召唤师峡谷" class="ev-map__img size-full object-cover opacity-90" />
        <i class="ev-map__dot absolute -mt-[5px] -ml-[5px] size-[10px] rounded-full bg-primary shadow-[0_0_0_2px_#12161f] [transform:scale(0.39)]" :style="mapPoint(row.position)" />
      </div>
    </div>
      <span class="ev-map__meta tnum text-xs text-subtle">
        {{ row.time }} · x {{ row.position?.x }} · y {{ row.position?.y }}
      </span>
    </div>

    <p v-if="!events.length" class="events__empty py-[10px] font-cjk text-xs text-subtle">这一局没有可用的时间线事件</p>
  </div>
</template>

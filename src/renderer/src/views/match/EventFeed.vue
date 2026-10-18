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
  <div class="events" :class="{ 'events--scroll': scroll }">
    <!-- Anchor：设计稿顶部「00:00:000 · 开始游戏」 -->
    <div class="ev ev--anchor">
      <span class="ev__rail">
        <i class="ev__line" />
      </span>
      <span class="ev__time tnum">00:00:000</span>
      <span class="ev__pill">
        <span class="ev__pill-icon"><AppIcon name="play" :size="13" /></span>
        <span class="ev__pill-text">开始游戏</span>
      </span>
    </div>

    <div v-for="(row, index) in shown(events, limit)" :key="`${row.time}-${index}`" class="ev-wrap">
      <div class="ev" :class="[`ev--${row.tone}`]">
      <!-- Rail：2px 竖线 + 圆点 -->
      <span class="ev__rail">
        <i class="ev__line" />
        <i class="ev__dot" />
      </span>

      <span class="ev__time tnum">{{ row.time }}</span>

      <!-- 击杀：击杀者 → 助攻 → chip → 受害者 → 名字 -->
      <span v-if="!isPlainEvent(row)" class="ev__body">
        <i v-if="row.killer" class="ev__av" :title="row.killer.name">
          <img v-if="row.killer.championIcon" :src="row.killer.championIcon" alt="" />
          <span v-else>{{ row.killer.initial }}</span>
        </i>
        <span v-if="assistIcons(row).length" class="ev__assists">
          <i
            v-for="assist in assistIcons(row)"
            :key="assist.participantId"
            class="ev__av ev__av--assist"
            :title="assist.name">
            <img v-if="assist.championIcon" :src="assist.championIcon" alt="" />
            <span v-else>{{ assist.initial }}</span>
          </i>
        </span>
        <span class="ev__chip" :class="`ev__chip--${row.tone}`">{{ killChipText(row) }}</span>
        <i v-if="row.victim" class="ev__av" :title="row.victim.name">
          <img v-if="row.victim.championIcon" :src="row.victim.championIcon" alt="" />
          <span v-else>{{ row.victim.initial }}</span>
        </i>
        <span class="ev__names">
          <span class="ev__name">{{ row.killer?.name || row.text }}</span>
          <span v-if="row.victim" class="ev__victim">→ {{ row.victim.name }}</span>
        </span>
      </span>

      <!-- 中立资源 / 建筑：只有一句话 -->
      <span v-else class="ev__body ev__body--plain">
        <span class="ev__plain">{{ row.text }}</span>
      </span>

      <span class="ev__spacer" />

      <span class="ev__tags">
        <span
          v-for="tag in row.tags ?? []"
          :key="tag"
          class="ev__tag"
          :class="`ev__tag--${tag === '一血' || tag === '团灭' ? 'gold' : 'hot'}`">
          {{ tag }}
        </span>
        <button
          v-if="row.damage"
          class="ev__tag ev__damage-tag"
          :class="{ 'ev__damage-tag--on': openDamage === index }"
          type="button"
          @click="toggleDamage(index, row)">
          <AppIcon name="swords" :size="12" />
          伤害明细
        </button>
        <button
          v-if="row.position"
          class="ev__tag ev__pos-tag"
          :class="{ 'ev__pos-tag--on': openPosition === index }"
          type="button"
          @click="togglePosition(index)">
          <AppIcon name="map-pin" :size="12" />
          查看位置
        </button>
      </span>
    </div>

    <!-- 伤害明细（设计稿 f8EI4S）：Head / Target / 构成条 / 每人一组（组内按技能拆行）/ 类型汇总 -->
    <div v-if="row.damage && openDamage === index" class="dmgpop">
      <header class="dmgpop__head">
        <AppIcon name="swords" :size="13" class="dmgpop__icon" />
        <span class="dmgpop__title">伤害明细</span>
        <span class="dmgpop__spacer" />
        <span class="dmgpop__time tnum">{{ row.time }}</span>
      </header>

      <div class="dmgpop__target">
        <i class="dmgpop__av"><img v-if="row.killer?.championIcon" :src="row.killer.championIcon" alt="" /><span v-else>{{ row.killer?.initial }}</span></i>
        <span class="dmgpop__tname">{{ row.killer?.name }}</span>
        <AppIcon name="arrow-right" :size="12" class="dmgpop__arrow" />
        <i class="dmgpop__av"><img v-if="row.victim?.championIcon" :src="row.victim.championIcon" alt="" /><span v-else>{{ row.victim?.initial }}</span></i>
        <span class="dmgpop__tname">{{ row.victim?.name }}</span>
        <span class="dmgpop__spacer" />
        <span class="dmgpop__total tnum">{{ row.damage.total.toLocaleString('en-US') }}</span>
      </div>

      <div class="dmgpop__bar">
        <i class="dmgpop__seg" :style="{ width: `${damageSegments(row).physical}%`, background: '#e05568' }" />
        <i class="dmgpop__seg" :style="{ width: `${damageSegments(row).magic}%`, background: '#4c8dff' }" />
        <i class="dmgpop__seg" :style="{ width: `${damageSegments(row).trueDamage}%`, background: '#f1f5f9' }" />
      </div>

      <div v-for="group in row.damage.groups" :key="group.participantId" class="dmgpop__group">
        <div class="dmgpop__grow">
          <i class="dmgpop__av"><img v-if="group.championIcon" :src="group.championIcon" alt="" /><span v-else>{{ group.name.slice(0, 1) }}</span></i>
          <span class="dmgpop__gname">{{ group.name }}</span>
          <span class="dmgpop__gval tnum">{{ group.total.toLocaleString('en-US') }}</span>
          <span class="dmgpop__gpct tnum">{{ group.percent }}%</span>
        </div>
        <div v-for="hit in group.hits" :key="`${hit.participantId}-${hit.spellName}`" class="dmgpop__skill">
          <i class="dmgpop__sicon">
            <img v-if="hitDisplay(hit).icon" :src="hitDisplay(hit).icon" alt="" />
            <svg v-else-if="hitDisplay(hit).glyph" class="dmgpop__sicon-glyph" viewBox="0 0 24 24">
              <use :href="`#icon-common-${hitDisplay(hit).glyph}`" />
            </svg>
          </i>
          <span class="dmgpop__sname" :title="hit.spellName ? hitDisplay(hit).name : 'SGP 未提供来源名（这类条目通常是装备或持续性伤害特效，实测常混合物理/魔法/真实三种）'">{{ hitDisplay(hit).name }}</span>
          <i class="dmgpop__tdot" :style="{ background: TYPE_COLOR[hit.type] }" />
          <span class="dmgpop__sval tnum">{{ hit.total.toLocaleString('en-US') }}</span>
          <span class="dmgpop__spct tnum">{{ percentOf(hit.total, row.damage.total) }}</span>
        </div>
      </div>

      <div class="dmgpop__divider" />
      <div class="dmgpop__types">
        <span class="dmgpop__chip"><i class="dmgpop__tdot" style="background: #e05568" />物理 {{ percentOf(row.damage.physical, row.damage.total) }}</span>
        <span class="dmgpop__chip"><i class="dmgpop__tdot" style="background: #4c8dff" />魔法 {{ percentOf(row.damage.magic, row.damage.total) }}</span>
        <span class="dmgpop__chip"><i class="dmgpop__tdot" style="background: #f1f5f9" />真实 {{ percentOf(row.damage.trueDamage, row.damage.total) }}</span>
      </div>
    </div>

    <!-- 查看位置：地图 + 事件点 -->
    <div v-if="row.position && openPosition === index" class="ev-detail ev-detail--map">
      <div class="ev-map">
        <img :src="mapUrl" alt="召唤师峡谷" class="ev-map__img" />
        <i class="ev-map__dot" :style="mapPoint(row.position)" />
      </div>
    </div>
      <span class="ev-map__meta tnum">
        {{ row.time }} · x {{ row.position?.x }} · y {{ row.position?.y }}
      </span>
    </div>

    <p v-if="!events.length" class="events__empty">这一局没有可用的时间线事件</p>
  </div>
</template>

<style scoped>
.events {
  display: flex;
  flex-direction: column;
  min-height: 0;
}
/* 伤害明细弹层（设计稿 f8EI4S：400 宽，底色 #141A25，圆角 11.1，内距 11.1，gap 6.7） */
.dmgpop {
  width: 400px;
  display: flex;
  flex-direction: column;
  gap: 6.7px;
  margin: 6px 0 8px 116px;
  padding: 11.1px;
  border-radius: 11.1px;
  background: #141a25;
  border: 1px solid #212a38;
}

.dmgpop__head {
  display: flex;
  align-items: center;
  gap: 6.7px;
}

.dmgpop__icon {
  color: #ff3b2f;
}

.dmgpop__title {
  font-family: var(--font-cn);
  font-size: var(--fs-sm);
  font-weight: 700;
  color: var(--text-primary);
}

.dmgpop__spacer {
  flex: 1;
}

.dmgpop__time {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

/* 目标：击杀者 → 受害者 + 总伤害 */
.dmgpop__target {
  display: flex;
  align-items: center;
  gap: 4.4px;
}

.dmgpop__av {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  overflow: hidden;
  flex: none;
  background: var(--slot);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 10px;
  color: var(--text-secondary);
}

.dmgpop__av img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.dmgpop__tname {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-primary);
}

.dmgpop__arrow {
  color: var(--text-muted);
}

.dmgpop__total {
  font-family: var(--font-body);
  font-size: var(--fs-sm);
  font-weight: 700;
  color: var(--text-primary);
}

/* 构成条 */
.dmgpop__bar {
  display: flex;
  height: 8px;
  border-radius: 3px;
  overflow: hidden;
  background: #222c3c;
}

.dmgpop__seg {
  height: 100%;
}

/* 每人一组 */
.dmgpop__group {
  display: flex;
  flex-direction: column;
  gap: 4.4px;
  padding-top: 3.3px;
}

.dmgpop__grow {
  display: flex;
  align-items: center;
  gap: 4.4px;
}

.dmgpop__gname {
  flex: 1;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-secondary);
}

.dmgpop__gval {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-primary);
}

.dmgpop__gpct {
  width: 34px;
  text-align: right;
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

/* 组内技能行（缩进 13.3） */
.dmgpop__skill {
  display: flex;
  align-items: center;
  gap: 6.7px;
  padding-left: 13.3px;
}

.dmgpop__sicon {
  width: 17.8px;
  height: 17.8px;
  border-radius: 6px;
  overflow: hidden;
  flex: none;
  background: var(--slot);
}

.dmgpop__sicon img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.dmgpop__sicon-glyph {
  width: 100%;
  height: 100%;
  padding: 2px;
  fill: none;
  stroke: var(--text-muted);
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.dmgpop__sname {
  flex: 1;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dmgpop__tdot {
  width: 5.3px;
  height: 5.3px;
  border-radius: 50%;
  flex: none;
}

.dmgpop__sval {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
}

.dmgpop__spct {
  width: 34px;
  text-align: right;
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

.dmgpop__divider {
  height: 1.1px;
  background: #212a38;
}

.dmgpop__types {
  display: flex;
  align-items: center;
  gap: 4.4px;
}

.dmgpop__chip {
  display: inline-flex;
  align-items: center;
  gap: 3.3px;
  padding: 3.3px 6.7px;
  border-radius: 6px;
  background: #1a2230;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

.ev-wrap {
  display: flex;
  flex-direction: column;
}

/* 展开面板：从 Rail 右侧开始，与事件正文对齐 */
.ev-detail {
  margin-left: 116px;
  padding: 8px 10px;
  border-radius: 8px;
  background: var(--bg-panel, #141a25);
  border: 1px solid #212a38;
}

/* 伤害构成条：物理 / 魔法 / 真实 */
.ev-detail__bar {
  display: flex;
  height: 6px;
  border-radius: 3px;
  overflow: hidden;
  background: #222c3c;
}

.ev-detail__seg {
  display: block;
  height: 100%;
}

.ev-detail__seg--phys {
  background: #e05568;
}

.ev-detail__seg--magic {
  background: #4c8dff;
}

.ev-detail__seg--true {
  background: #ffffff;
}

.ev-detail__list {
  margin: 6px 0 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.ev-detail__row {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: var(--fs-xs);
}

.ev-detail__av {
  width: 18px;
  height: 18px;
  border-radius: 4px;
  overflow: hidden;
  background: var(--slot);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  font-size: 10px;
  color: var(--text-secondary);
}

.ev-detail__av img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.ev-detail__name {
  color: var(--text-primary);
}

.ev-detail__spell-icon {
  width: 16px;
  height: 16px;
  border-radius: 4px;
  overflow: hidden;
  flex: none;
  background: var(--slot);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.ev-detail__spell-icon img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.ev-detail__spell {
  color: var(--text-muted);
  font-size: 11px;
}

.ev-detail__spacer {
  flex: 1;
}

.ev-detail__num {
  color: #ff8a7a;
  font-weight: 600;
}

/* 地图面板 */
.ev-detail--map {
  display: flex;
  align-items: center;
  gap: 10px;
}

.ev-map {
  position: relative;
  width: 200px;
  height: 200px;
  flex: none;
  border-radius: 6px;
  overflow: hidden;
}

.ev-map__img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  opacity: 0.9;
}

.ev-map__dot {
  position: absolute;
  width: 10px;
  height: 10px;
  margin: -5px 0 0 -5px;
  border-radius: 50%;
  background: var(--blade);
  box-shadow: 0 0 0 2px #12161f;
  transform: scale(0.39); /* 512 → 200 的缩放补偿 */
  transform-origin: center;
}

.ev-map__meta {
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

/* 两个可点 Tag 的样式（照设计稿 qFJsc） */
.ev__damage-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  background: rgba(53, 192, 138, 0.08);
  border: none;
  color: var(--win);
  cursor: pointer;
}

.ev__damage-tag--on {
  background: rgba(53, 192, 138, 0.2);
}

.ev__pos-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  background: #1a2230;
  border: 1px solid #212a38;
  color: var(--text-secondary);
  cursor: pointer;
}

.ev__pos-tag--on {
  color: var(--text-primary);
  border-color: var(--blade);
}

.events--scroll {
  overflow: auto;
}

/* 设计稿 Event 行高 48.9、Anchor 44.4 */
.ev {
  display: flex;
  align-items: center;
  height: 49px;
}
.ev--anchor {
  height: 44px;
}

/* Rail：28.9 宽容器，2px 竖线居中，圆点 9px 带 2px 底色描边 */
.ev__rail {
  position: relative;
  flex: none;
  width: 29px;
  height: 100%;
}
.ev__line {
  position: absolute;
  left: 13px;
  top: 0;
  width: 2px;
  height: 100%;
  background: var(--border);
}
.ev__dot {
  position: absolute;
  left: 10px;
  top: 50%;
  width: 9px;
  height: 9px;
  margin-top: -4px;
  border-radius: 50%;
  box-shadow: 0 0 0 2px var(--bg-elevated);
}
.ev--win .ev__dot {
  background: var(--win);
}
.ev--loss .ev__dot {
  background: var(--loss);
}
.ev--muted .ev__dot {
  background: var(--text-muted);
}

/* Time：宽 86.7、等宽数字 */
.ev__time {
  flex: none;
  width: 87px;
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

/* Anchor 的胶囊 */
.ev__pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 2px 10px;
  border-radius: var(--r-lg);
  background: var(--bg-panel);
  border: 1px solid var(--border);
}
.ev__pill-icon {
  display: inline-flex;
  color: var(--win);
}
.ev__pill-text {
  font-family: var(--font-cn);
  font-size: var(--fs-sm);
  font-weight: 600;
  color: var(--text-primary);
}

/* Body：头像 35.6 / 助攻 20 / chip / 名字 */
.ev__body {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}
.ev__body--plain {
  gap: 0;
}
.ev__av {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: 9px;
  overflow: hidden;
  background: var(--slot);
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
}
.ev__av img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.ev__av--assist {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  font-size: 10px;
}
.ev__assists {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}
.ev__chip {
  flex: none;
  padding: 2px 8px;
  border-radius: var(--r-lg);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
}
.ev__chip--win {
  background: var(--win-soft);
  color: var(--win);
}
.ev__chip--loss {
  background: var(--loss-soft);
  color: var(--loss);
}
.ev__chip--muted {
  background: var(--bg-hover);
  color: var(--text-secondary);
}
.ev__names {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}
.ev__name {
  font-family: var(--font-cn);
  font-size: var(--fs-sm);
  font-weight: 600;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ev__victim {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ev__plain {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
}
.ev__spacer {
  flex: 1;
  min-width: 8px;
}
.ev__tags {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex: none;
}
.ev__tag {
  padding: 2px 8px;
  border-radius: 6px;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
}
.ev__tag--gold {
  background: var(--accent-gold-soft, #e8a93c1f);
  color: var(--accent-gold);
}
.ev__tag--hot {
  background: var(--loss-soft);
  color: var(--loss);
}
.events__empty {
  padding: 10px 0;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
</style>

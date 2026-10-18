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
 */
import { computed } from 'vue'
import AppIcon from '@renderer/components/AppIcon.vue'
import Avatar from './Avatar.vue'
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
</script>

<template>
  <div
    class="mrow"
    :class="[match.win ? 'mrow--win' : 'mrow--loss', expanded ? 'mrow--expanded' : '']"
    role="button"
    tabindex="0"
    @click="$emit('click')">
    <span class="mrow__bar" />

    <div class="mrow__left">
      <!-- L1：头像 / 双招符文 / 英雄 / KDA / 伤害 / 补刀 -->
      <div class="mrow__l1">
        <div class="mrow__avatar">
          <Avatar
            :size="44"
            :radius="12"
            :src="match.championIcon"
            :initial="match.championName.slice(0, 1)"
            :alt="match.championName" />
          <span v-if="match.party?.size" class="mrow__duo">
            <AppIcon name="users" :size="8" />
            <span>{{ match.party.size }}</span>
          </span>
        </div>

        <div class="mrow__config">
          <span class="mrow__spells">
            <span v-for="(spell, index) in spells" :key="index" class="mrow__spell">
              <img v-if="spell" :src="spell" alt="" />
            </span>
          </span>
          <span class="mrow__runes">
            <span class="mrow__rune mrow__rune--k">
              <img v-if="match.runes?.keystone" :src="match.runes.keystone" alt="" />
            </span>
            <span class="mrow__rune mrow__rune--s">
              <img v-if="match.runes?.secondary" :src="match.runes.secondary" alt="" />
            </span>
          </span>
        </div>

        <div class="mrow__champ">
          <div class="mrow__name-row">
            <span class="mrow__champ-name">{{ match.championName }}</span>
            <span class="mrow__position">{{ match.position }}</span>
          </div>
        </div>

        <div class="mrow__col mrow__col--kda">
          <span class="mrow__strong tnum">{{ match.kda }}</span>
          <span class="mrow__muted tnum">
            {{ match.kdaRatio }}
            <template v-if="match.killParticipation !== undefined">
              · 参团 {{ match.killParticipation }}%
            </template>
          </span>
        </div>

        <div class="mrow__col mrow__col--dmg">
          <span v-if="match.damage?.pct !== undefined" class="mrow__dmg-pct tnum">
            {{ match.damage.pct }}%
          </span>
          <span v-else class="mrow__dmg-pct mrow__dmg-pct--empty">—</span>
          <span class="mrow__dmg-value tnum">{{ match.damage?.value ?? '' }}</span>
        </div>

        <div class="mrow__col mrow__col--cs">
          <span class="mrow__strong tnum">{{ match.cs }}</span>
          <span class="mrow__muted tnum">{{ match.csPerMin }}</span>
        </div>
      </div>

      <!-- L2：胜负 / 装备 / 徽标 -->
      <div class="mrow__l2">
        <span class="mrow__result">{{ match.win ? '胜利' : '失败' }}</span>
        <span class="mrow__items">
          <span v-for="(item, index) in slots" :key="index" class="mrow__item">
            <img v-if="item" :src="item" alt="" />
          </span>
        </span>
        <!-- 战绩列表项标签：一行最多 3 枚 + 「+2」（设计稿 第四节） -->
        <span v-if="visibleTags.length" class="mrow__tags">
          <span
            v-for="tag in visibleTags"
            :key="tag.id"
            class="mrow__tag"
            :class="[`mrow__tag--${tag.kind}`]"
            :style="tagStyle(tag)"
            :title="tag.hint">
            <AppIcon v-if="tag.icon" :name="tag.icon" />
            <span>{{ tag.text }}</span>
          </span>
          <span v-if="hiddenTags.length" class="mrow__more" :title="hiddenText">
            +{{ hiddenTags.length }}
          </span>
        </span>
        <!-- 兼容：只有旧 badges 时仍按旧样式渲染 -->
        <span v-else-if="badges.length" class="mrow__tags">
          <span
            v-for="item in badges"
            :key="item.label"
            class="mrow__badge"
            :style="{ background: item.style.background, color: item.style.color }">
            <AppIcon
              :name="item.style.icon"
              :size="9"
              :style="{ color: item.style.iconColor ?? item.style.color }" />
            <span>{{ item.label }}</span>
          </span>
        </span>
      </div>

      <!-- L3：队列 / 时长 / 相对时间 / 地图 -->
      <div class="mrow__l3">
        <span class="mrow__queue">{{ match.queue }}</span>
        <span class="mrow__duration tnum">{{ match.duration }}</span>
        <span class="mrow__timeago">{{ match.timeAgo }}</span>
        <span v-if="match.map" class="mrow__map">{{ match.map }}</span>
      </div>
    </div>

    <!-- Roster：整局 10 人 -->
    <div v-if="rosterBlue.length || rosterRed.length" class="mrow__roster">
      <div class="mrow__roster-col">
        <div v-for="(player, index) in rosterBlue" :key="`b${index}`" class="mrow__roster-row">
          <span class="mrow__roster-av">
            <img v-if="player.icon" :src="player.icon" alt="" />
          </span>
          <span class="mrow__roster-name" :title="player.name">{{ player.name }}</span>
        </div>
      </div>
      <span class="mrow__roster-div" />
      <div class="mrow__roster-col">
        <div v-for="(player, index) in rosterRed" :key="`r${index}`" class="mrow__roster-row">
          <span class="mrow__roster-av">
            <img v-if="player.icon" :src="player.icon" alt="" />
          </span>
          <span class="mrow__roster-name" :title="player.name">{{ player.name }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* 设计稿：整行 98 高，底色按胜负，左侧 3px 竖条 */
.mrow {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 98px;
  padding: 0 12px 0 0;
  border-radius: 12px;
  cursor: pointer;
  transition: filter 0.15s ease;
  min-width: 0;
}
.mrow:hover {
  filter: brightness(1.12);
}
/* 设计稿（当前版）：行底色改实色混色（18% 压面板色），胜负一眼能看出来 */
.mrow--win {
  background: var(--row-win);
}
.mrow--loss {
  background: var(--row-loss);
}
.mrow--expanded.mrow--win {
  background: #35c08a1f;
}
.mrow--expanded.mrow--loss {
  background: #e055681f;
}

.mrow__bar {
  flex: none;
  width: 3px;
  height: 98px;
  border-radius: 2px;
}
.mrow--win .mrow__bar {
  background: var(--win);
}
.mrow--loss .mrow__bar {
  background: var(--loss);
}

.mrow__left {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  padding-left: 2px;
}

/* ---------- L1（44 高） ---------- */
.mrow__l1 {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 44px;
  min-width: 0;
}

.mrow__avatar {
  position: relative;
  flex: none;
  width: 44px;
  height: 44px;
  border-radius: 12px;
  /* 设计稿：英雄头像 2px 胜/负描边 */
  outline: 2px solid transparent;
}
.mrow--win .mrow__avatar {
  outline-color: var(--win);
}
.mrow--loss .mrow__avatar {
  outline-color: var(--loss);
}
.mrow__duo {
  position: absolute;
  left: 0;
  bottom: -2px;
  height: 13px;
  padding: 0 4px;
  border-radius: 4px;
  background: var(--blade);
  color: #fff;
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  display: inline-flex;
  align-items: center;
  gap: 1px;
}

/* Config：双招 + 符文 */
.mrow__config {
  flex: none;
  width: 40px;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.mrow__spells {
  display: flex;
  gap: 2px;
}
.mrow__spell {
  width: 17px;
  height: 17px;
  border-radius: 5px;
  overflow: hidden;
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.mrow__spell img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.mrow__runes {
  display: flex;
  align-items: center;
  gap: 2px;
}
.mrow__rune {
  border-radius: 50%;
  overflow: hidden;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--bg-elevated);
}
.mrow__rune--k {
  width: 17px;
  height: 17px;
}
.mrow__rune--s {
  width: 14px;
  height: 14px;
}
.mrow__rune img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

/* 设计稿排版参数：Left 550（L1 子项 495 + 5×11 gap），ChampCol 104 */
.mrow__champ {
  flex: none;
  width: 104px;
  min-width: 0;
}
.mrow__name-row {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.mrow__champ-name {
  font-family: var(--font-cn);
  font-size: var(--fs-sm);
  font-weight: 600;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mrow__position {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

.mrow__col {
  display: flex;
  flex-direction: column;
  flex: none;
  min-width: 0;
}
/* 设计稿：KdaCol 129 → 136（KDA + 参团率 实测 135 宽） */
.mrow__col--kda {
  width: 136px;
  gap: 3px;
}
.mrow__col--dmg {
  width: 84px;
  gap: 2px;
}
/* 设计稿：DmgCol 93 → 84、CsCol 78 → 64 */
.mrow__col--cs {
  width: 64px;
  gap: 3px;
}

.mrow__strong {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-primary);
}
.mrow__muted {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.mrow__dmg-pct {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--badge-red-fg, var(--loss));
}
.mrow__dmg-pct--empty {
  color: var(--text-muted);
}
.mrow__dmg-value {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

/* ---------- L2（26 高）：胜负 / 装备 / 徽标 ---------- */
.mrow__l2 {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 26px;
  min-width: 0;
}
.mrow__result {
  flex: none;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  /* 设计稿里「胜利/失败」与头像左对齐 */
  padding-left: 44px;
}
.mrow--win .mrow__result {
  color: var(--win);
}
.mrow--loss .mrow__result {
  color: var(--loss);
}
.mrow__items {
  display: flex;
  gap: 3px;
}
.mrow__item {
  width: 20px;
  height: 20px;
  border-radius: 5px;
  overflow: hidden;
  background: var(--slot);
}
.mrow__item img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.mrow__tags {
  display: flex;
  align-items: center;
  gap: 3px;
  min-width: 0;
  overflow: hidden;
}
/* 设计稿：标签高 23 · 圆角 radius-lg · 内边距 2/9 · 字号 fs-xs · 间距 4 */
.mrow__tag {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  height: 23px;
  padding: 0 9px;
  border-radius: 8px;
  border: 1px solid transparent;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  white-space: nowrap;
}
.mrow__tag--hard {
  font-weight: 700;
}
/* 「+2」折叠 chip：44 × 23 中性底（对应设计稿的 44px 预留宽度） */
.mrow__more {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 23px;
  border-radius: 8px;
  background: var(--bg-panel);
  color: var(--text-muted);
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  font-weight: 600;
  cursor: default;
}

/* ---------- L3（18 高）：队列 / 时长 / 时间 / 地图 ---------- */
.mrow__l3 {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 18px;
  min-width: 0;
}
.mrow__queue {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
}
.mrow__duration {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
}
.mrow__timeago {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.mrow__map {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

/* ---------- Roster：整局 10 人 ---------- */
/* 设计稿：Roster 211 → 320（两列各 151，名字列可用 127，16 字符不换行） */
.mrow__roster {
  flex: none;
  width: 320px;
  height: 88px;
  display: flex;
  gap: 8px;
  padding: 4px 0;
}
.mrow__roster-col {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.mrow__roster-row {
  display: flex;
  align-items: center;
  gap: 4px;
  height: 16px;
  min-width: 0;
}
.mrow__roster-av {
  flex: none;
  width: 16px;
  height: 16px;
  border-radius: 5px;
  overflow: hidden;
  background: #2e3b57;
}
.mrow__roster-av img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.mrow__roster-name {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
  /* 设计稿：Nm 用 textGrowth:auto 永不换行，超出按可用宽度截断 + 省略号 */
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
}
.mrow__roster-div {
  flex: none;
  width: 1px;
  background: var(--border);
}
</style>

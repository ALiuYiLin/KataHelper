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
        <MatchRowTags
          :visible-tags="visibleTags"
          :hidden-count="hiddenTags.length"
          :hidden-text="hiddenText"
          :badges="badges"
          :tag-style="tagStyle" />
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
    <MatchRowRoster :blue="rosterBlue" :red="rosterRed" />
  </div>
</template>

<style scoped src="./match-row.css"></style>

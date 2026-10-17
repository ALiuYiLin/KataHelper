<script setup lang="ts">
/**
 * 目标与事件（设计稿 `Objectives`，帧 i2bLtq）。
 *
 * 数据是**真的**：`GET /lol-match-history/v1/game-timelines/{gameId}` 的 events
 * （实测只有 CHAMPION_KILL / ELITE_MONSTER_KILL / BUILDING_KILL）。
 * 事件归哪一方：优先看 `killerId` 的阵营；`BUILDING_KILL` 的 `teamId` 是**被推**的一方，
 * 所以判不出来时取反。判不出阵营时点用中性色、不显示「蓝/红」标签。
 */
import type { EventRow } from './types'

withDefaults(
  defineProps<{
    events: EventRow[]
    /** 只显示前 N 条（设计稿概览卡高度有限） */
    limit?: number
    /** 超出时内部滚动（时间线 Tab 用） */
    scroll?: boolean
  }>(),
  { limit: 0, scroll: false }
)

function tagText(teamId: number): string {
  if (teamId === 100) return '蓝'
  if (teamId === 200) return '红'
  return ''
}

/** 标签配色：一血/团灭用金色，多杀用红色，其余中性 */
function chipTone(tag: string): 'gold' | 'hot' | 'plain' {
  if (tag === '一血' || tag === '团灭') return 'gold'
  if (tag.includes('杀')) return 'hot'
  return 'plain'
}
</script>

<template>
  <div class="events" :class="{ 'events--scroll': scroll }">
    <div
      v-for="(row, index) in limit > 0 ? events.slice(0, limit) : events"
      :key="index"
      class="events__row">
      <span class="events__time tnum">{{ row.time }}</span>
      <span class="events__dot" :class="`events__dot--${row.tone}`" />
      <span class="events__text">{{ row.text }}</span>
      <span
        v-for="tag in row.tags ?? []"
        :key="tag"
        class="events__chip"
        :class="`events__chip--${chipTone(tag)}`">
        {{ tag }}
      </span>
      <span v-if="tagText(row.teamId)" class="events__tag" :class="`events__tag--${row.tone}`">
        {{ tagText(row.teamId) }}
      </span>
    </div>
    <p v-if="!events.length" class="events__empty">这一局没有可用的时间线事件</p>
  </div>
</template>

<style scoped>
.events {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-height: 0;
}
.events--scroll {
  overflow: auto;
}
.events__row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 18px;
}
.events__time {
  flex: none;
  width: 38px;
  text-align: right;
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
.events__dot {
  flex: none;
  width: 6px;
  height: 6px;
  border-radius: 50%;
}
.events__dot--win {
  background: var(--win);
}
.events__dot--loss {
  background: var(--loss);
}
.events__dot--muted {
  background: var(--text-muted);
}
.events__text {
  flex: 1;
  min-width: 0;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.events__tag {
  flex: none;
  padding: 2px 6px;
  border-radius: 5px;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
}
.events__chip {
  flex: none;
  padding: 1px 5px;
  border-radius: 4px;
  border: 1px solid var(--border);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-secondary);
}
.events__chip--gold {
  border-color: color-mix(in srgb, var(--accent-gold) 45%, transparent);
  color: var(--accent-gold);
}
.events__chip--hot {
  border-color: color-mix(in srgb, var(--loss) 45%, transparent);
  color: var(--loss);
}
.events__tag--win {
  background: var(--win-soft);
  color: var(--win);
}
.events__tag--loss {
  background: var(--loss-soft);
  color: var(--loss);
}
.events__empty {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
</style>

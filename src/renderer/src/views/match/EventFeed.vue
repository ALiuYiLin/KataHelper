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
import AppIcon from '@renderer/components/AppIcon.vue'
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

    <div
      v-for="(row, index) in shown(events, limit)"
      :key="`${row.time}-${index}`"
      class="ev"
      :class="[`ev--${row.tone}`]">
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

      <span v-if="(row.tags ?? []).length" class="ev__tags">
        <span
          v-for="tag in row.tags"
          :key="tag"
          class="ev__tag"
          :class="`ev__tag--${tag === '一血' || tag === '团灭' ? 'gold' : 'hot'}`">
          {{ tag }}
        </span>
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

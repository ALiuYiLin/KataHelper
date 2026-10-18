<script setup lang="ts">
/**
 * 对局助手的一名玩家卡（设计稿 TeamColumn · PlayerCard）。
 *
 * 原页面把这段标记写在 `v-for` 的循环体里（117 行），这里抽成组件；
 * 所有派生值（头像/等级/胜率文案/标签/最近 20 局）由 TeamColumn 预先算好传入，
 * 组件本身只负责渲染，不含业务判断。
 */
import AppIcon from '@renderer/components/AppIcon.vue'
import Avatar from '@renderer/components/ui/Avatar.vue'

export interface PlayerCardTagVm {
  id: string
  text: string
  color: string
  soft?: boolean
}

export interface PlayerCardHistVm {
  win: boolean
  championIcon?: string
  queueName: string
  kda: string
}

export interface PlayerCardVm {
  key: string
  me: boolean
  name: string
  order: number
  level?: number
  avatarInitial: string
  avatarIcon?: string
  rank: string
  flexRank?: string
  winRateText: string
  /** 胜率配色：win = 正常，low = 低于平均，none = 没有样本 */
  winRateTone: 'win' | 'low' | 'none'
  kdaText: string
  hasSummary: boolean
  position?: string
  soloKillsText: string
  tags: PlayerCardTagVm[]
  tagOverflow: number
  tagAllText: string
  history: PlayerCardHistVm[]
  style?: Record<string, string>
}

defineProps<{ vm: PlayerCardVm }>()
const emit = defineEmits<{ copyName: [] }>()

/** 软标签底色（与页面里的 softTagStyle 同一口径：18% 混色） */
function softTagStyle(color: string): Record<string, string> {
  return { background: `color-mix(in srgb, ${color} 18%, transparent)`, color }
}
</script>

<template>
  <article class="card" :class="{ 'card--me': vm.me }" :style="vm.style">
    <div class="card__head">
      <div class="card__av">
        <Avatar
          :size="40"
          :radius="10"
          :initial="vm.avatarInitial"
          :src="vm.avatarIcon"
          color="var(--slot)"
          :alt="vm.name" />
        <span v-if="vm.level" class="card__lv">{{ vm.level }}</span>
        <span v-else class="card__order">{{ vm.order }}</span>
      </div>
      <div class="card__titles">
        <div class="card__name-row">
          <span class="card__name" :title="vm.name">{{ vm.name }}</span>
          <span class="card__sp" />
          <button
            class="card__more"
            type="button"
            title="复制召唤师名字"
            @click.stop="emit('copyName')">
            <AppIcon name="ellipsis" :size="12" />
          </button>
        </div>
        <span class="card__rank-row">
          <AppIcon name="swords" :size="10" />
          <span class="card__rank">{{ vm.rank }}</span>
        </span>
        <span class="card__rank-row card__rank-row--flex">
          <AppIcon name="shield" :size="10" />
          <span class="card__rank">{{ vm.flexRank || '未定级' }}</span>
        </span>
      </div>
    </div>

    <div class="card__stats">
      <span class="stat">
        <span class="stat__label">胜率</span>
        <span
          class="stat__value"
          :class="{
            'stat__value--win': vm.winRateTone === 'win',
            'stat__value--low': vm.winRateTone === 'low'
          }">
          {{ vm.winRateText }}
        </span>
      </span>
      <span class="stat">
        <span class="stat__label">KDA</span>
        <span class="stat__value" :class="{ 'stat__value--win': vm.hasSummary }">
          {{ vm.kdaText }}
        </span>
      </span>
      <span class="stat">
        <span class="stat__label">位置</span>
        <span class="stat__value">{{ vm.position || '—' }}</span>
      </span>
      <span class="stat">
        <span class="stat__label">单杀</span>
        <span class="stat__value" :class="{ 'stat__value--blade': vm.hasSummary }">
          {{ vm.soloKillsText }}
        </span>
      </span>
    </div>

    <div class="card__tags">
      <span
        v-for="tag in vm.tags"
        :key="tag.id"
        class="ptag"
        :style="softTagStyle(tag.color)"
        :title="tag.text">
        {{ tag.text }}
      </span>
      <span v-if="vm.tagOverflow > 0" class="ptag ptag--more" :title="vm.tagAllText">
        +{{ vm.tagOverflow }}
      </span>
    </div>

    <div class="card__history">
      <div class="hist-list">
        <div
          v-for="(row, index) in vm.history"
          :key="index"
          class="hist"
          :class="row.win ? 'hist--win' : 'hist--loss'">
          <span class="hist__champ">
            <img v-if="row.championIcon" :src="row.championIcon" alt="" />
          </span>
          <span class="hist__queue">{{ row.queueName }}</span>
          <span class="hist__result" :class="row.win ? 'hist__result--win' : 'hist__result--loss'">
            {{ row.win ? '胜' : '负' }}
          </span>
          <span class="hist__sp" />
          <span class="hist__kda tnum">{{ row.kda }}</span>
        </div>
      </div>
    </div>
  </article>
</template>

<style scoped>
.card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  /* 设计稿：卡片 244×321（头部 54 / 四格 40 / 标签 22 / 对局列表视口） */
  height: 321px;
  padding: 12px;
  border-radius: 12px;
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  overflow: hidden;
  min-width: 0;
}

.card--me {
  background: var(--party-row-bg, var(--blade-soft));
}

.card__head {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 54px;
  min-width: 0;
}

.card__av {
  position: relative;
  flex: none;
  width: 40px;
  height: 40px;
}

.card__lv,
.card__order {
  position: absolute;
  left: -2px;
  top: -2px;
  min-width: 20px;
  height: 14px;
  padding: 0 3px;
  border-radius: 4px;
  background: #000000b8;
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  line-height: 14px;
  text-align: center;
  color: #fff;
}

.card__titles {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1;
}

.card__name-row {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
}

.card__name {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.card__sp {
  flex: 1;
}

.card__more {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
}

.card__more:hover {
  background: var(--bg-hover);
  color: var(--text-primary);
}

.card__rank-row {
  display: flex;
  align-items: center;
  gap: 4px;
  color: var(--text-muted);
}

.card__rank-row--flex {
  opacity: 0.75;
}

.card__rank {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.card__stats {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 4px;
  height: 40px;
  padding: 5px 0;
  border-radius: 9px;
  background: var(--bg-panel);
}

.stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1px;
  min-width: 0;
}

.stat__label {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

.stat__value {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  font-weight: 700;
  color: var(--text-primary);
}

.stat__value--win {
  color: var(--win);
}

.stat__value--blade {
  color: var(--blade-strong);
}

.stat__value--low {
  color: var(--loss);
}

.card__tags {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  min-height: 22px;
  max-height: 44px;
  overflow: hidden;
}

.ptag {
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 7px;
  border-radius: 6px;
  border: 1px solid transparent;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  white-space: nowrap;
}

.ptag--more {
  background: #ffffff12;
  border-color: transparent;
  color: var(--text-secondary);
  font-weight: 500;
  cursor: default;
}

.card__history {
  flex: 1;
  min-height: 0;
  display: flex;
  gap: 4px;
}

.hist-list {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--text-muted) var(--bg-panel);
}

.hist-list::-webkit-scrollbar {
  width: 3px;
}

.hist-list::-webkit-scrollbar-track {
  background: var(--bg-panel);
  border-radius: 2px;
}

.hist-list::-webkit-scrollbar-thumb {
  background: var(--text-muted);
  border-radius: 2px;
}

.hist {
  display: flex;
  align-items: center;
  gap: 5px;
  height: 28px;
  padding: 0 5px;
  border-radius: 6px;
  min-width: 0;
  flex: none;
  border-left: 2px solid transparent;
}

.hist--win {
  background: var(--win-soft);
  border-left-color: var(--win);
}

.hist--loss {
  background: var(--loss-soft);
  border-left-color: var(--loss);
}

.hist__champ {
  width: 18px;
  height: 18px;
  border-radius: 4px;
  overflow: hidden;
  background: var(--slot);
  flex: none;
}

.hist__champ img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.hist__queue {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.hist__result {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
}

.hist__result--win {
  color: var(--win);
}

.hist__result--loss {
  color: var(--loss);
}

.hist__sp {
  flex: 1;
}

.hist__kda {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-primary);
  white-space: nowrap;
}
</style>

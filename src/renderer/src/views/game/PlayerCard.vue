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

<style scoped src="./player-card.css"></style>

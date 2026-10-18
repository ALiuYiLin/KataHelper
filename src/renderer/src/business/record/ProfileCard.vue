<script setup lang="ts">
/** 战绩页的资料卡（设计稿 ProfileCard：头像 / 名字 / 三个 chip / 胜率环 / 两张段位卡）。 */
import { ref } from 'vue'
import AppIcon from '@renderer/components/AppIcon.vue'
import Chip from '@renderer/components/ui/Chip.vue'
import WinRateDonut from '@renderer/components/ui/WinRateDonut.vue'

export interface RankCardVm {
  queue: string
  tier: string
  record: string
  lp: number | string
  emblem?: string
}

export interface ProfileVm {
  avatarUrl?: string
  initial?: string
  level: number | string
  name: string
  tagLine?: string
  platformName: string
  updatedText: string
  viewingOther: boolean
  friendsOnlineText: string
  summary: { percent: number; wins: number; losses: number; trend?: string }
  gamesCount: number
  rankCards: RankCardVm[]
  refreshing: boolean
  disconnected: boolean
}

defineProps<{ vm: ProfileVm }>()
const emit = defineEmits<{ refresh: [] }>()

/** 段位徽章加载失败（CDN 缺图时回退到 shield 图标）—— 原来是页面里的状态，跟着组件走 */
const failedEmblems = ref<Record<string, boolean>>({})
function markEmblemFailed(url?: string): void {
  if (url) failedEmblems.value[url] = true
}
</script>

<template>
  <section v-if="!vm.disconnected" class="profile">
    <div class="profile__identity">
      <div class="profile__avatar">
        <img v-if="vm.avatarUrl" class="profile__avatar-img" :src="vm.avatarUrl" :alt="vm.name" />
        <span v-else class="profile__initial">{{ vm.initial || '?' }}</span>
        <span class="profile__level">{{ vm.level }}</span>
      </div>
      <div class="profile__name-block">
        <div class="profile__name-row">
          <span class="profile__name">{{ vm.name }}</span>
          <span v-if="vm.tagLine" class="profile__tag">#{{ vm.tagLine }}</span>
        </div>
        <div class="profile__chips">
          <Chip icon="server" :text="vm.platformName || '未知大区'" />
          <Chip icon="history" :text="`${vm.updatedText}更新`" />
          <!-- 好友在线数是「我的」，看别人时不显示 -->
          <Chip v-if="!vm.viewingOther" icon="users" :text="vm.friendsOnlineText" />
        </div>
      </div>
      <div class="profile__actions">
        <button
          class="profile__refresh"
          type="button"
          :disabled="vm.refreshing || vm.disconnected"
          @click="emit('refresh')">
          <AppIcon name="refresh-cw" :size="15" />
          <span>刷新战绩</span>
        </button>
        <button class="profile__more" type="button">
          <AppIcon name="ellipsis" :size="16" />
        </button>
      </div>
    </div>

    <span class="profile__divider" />

    <div class="profile__stats">
      <div class="profile__winrate">
        <WinRateDonut
          :percent="vm.summary.percent"
          :tone="vm.summary.percent >= 50 ? 'win' : 'loss'" />
        <div class="profile__wr-info">
          <span class="profile__wr-label">近 {{ vm.gamesCount }} 场</span>
          <span class="profile__wr-value">{{ vm.summary.wins }} 胜 {{ vm.summary.losses }} 负</span>
          <span v-if="vm.summary.trend" class="profile__wr-trend">{{ vm.summary.trend }}</span>
        </div>
      </div>

      <span class="profile__vdivider" />

      <div v-for="card in vm.rankCards" :key="card.queue" class="rank-card">
        <div class="rank-card__emblem">
          <img
            v-if="card.emblem && !failedEmblems[card.emblem]"
            :src="card.emblem"
            alt=""
            @error="markEmblemFailed(card.emblem)" />
          <AppIcon v-else name="shield" :size="22" />
        </div>
        <div class="rank-card__info">
          <span class="rank-card__queue">{{ card.queue }}</span>
          <span class="rank-card__tier">{{ card.tier }}</span>
          <span class="rank-card__record">{{ card.record }}</span>
        </div>
        <div class="rank-card__lp">
          <span class="rank-card__lp-value">{{ card.lp }}</span>
          <!-- 他人模式的 LP 拿不到（ranked-stats 对别人 500、对自己返回 NA），
               这时值是 '—'，就别再挂一个孤零零的 LP 单位 -->
          <span v-if="typeof card.lp === 'number'" class="rank-card__lp-label">LP</span>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.profile {
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: 20px;
  border-radius: var(--r-xl);
  background: var(--glass);
  border: 1px solid var(--border-glass-strong);
  backdrop-filter: blur(10px);
}

.profile__identity {
  display: flex;
  align-items: center;
  gap: 16px;
}

.profile__avatar {
  position: relative;
  flex: none;
  width: 72px;
  height: 72px;
  border-radius: 20px;
  background: var(--blade-gradient);
  display: flex;
  align-items: center;
  justify-content: center;
}

.profile__avatar-img {
  width: 100%;
  height: 100%;
  border-radius: 20px;
  object-fit: cover;
}

.profile__initial {
  font-family: var(--font-cn);
  font-size: var(--fs-xl);
  font-weight: 700;
  color: #fff;
}

.profile__level {
  position: absolute;
  right: 0;
  bottom: 0;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: var(--bg-app);
  border: 2px solid var(--border-strong);
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  font-weight: 700;
  color: var(--text-secondary);
}

.profile__name-block {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.profile__name-row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.profile__name {
  font-family: var(--font-body);
  font-size: var(--fs-xl);
  font-weight: 700;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.profile__tag {
  font-family: var(--font-body);
  font-size: var(--fs-sm);
  color: var(--text-muted);
}

.profile__chips {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.profile__actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.profile__refresh {
  display: flex;
  align-items: center;
  gap: 7px;
  height: 38px;
  padding: 0 16px;
  border-radius: var(--r-md);
  background: var(--blade);
  color: #fff;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  transition: filter 0.15s ease;
}

.profile__refresh:hover {
  filter: brightness(1.08);
}

.profile__refresh:disabled {
  opacity: 0.6;
}

.profile__more {
  width: 38px;
  height: 38px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--r-md);
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  color: var(--text-secondary);
}

.profile__divider {
  height: 1px;
  background: var(--border);
}

.profile__stats {
  display: flex;
  align-items: center;
  gap: 20px;
}

.profile__winrate {
  display: flex;
  align-items: center;
  gap: 14px;
}

.profile__wr-info {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.profile__wr-label {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

.profile__wr-value {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-primary);
}

.profile__wr-trend {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--win);
}

.profile__vdivider {
  width: 1px;
  height: 52px;
  background: var(--border);
}

.rank-card {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  border-radius: var(--r-lg);
  background: var(--bg-elevated);
}

.rank-card__emblem {
  flex: none;
  width: 46px;
  height: 46px;
  border-radius: 13px;
  background: var(--blade-soft);
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  color: var(--blade-strong);
}

.rank-card__emblem img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.rank-card__info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.rank-card__queue {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

.rank-card__tier {
  font-family: var(--font-cn);
  font-size: var(--fs-base);
  font-weight: 700;
  color: var(--text-primary);
}

.rank-card__record {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
}

.rank-card__lp {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
}

.rank-card__lp-value {
  font-family: var(--font-body);
  font-size: var(--fs-sm);
  font-weight: 700;
  color: var(--blade-strong);
}

.rank-card__lp-label {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
</style>

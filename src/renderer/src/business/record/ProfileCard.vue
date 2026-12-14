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
  <section
    v-if="!vm.disconnected"
    class="profile flex flex-col gap-[18px] rounded-xl border border-border-glass-strong bg-glass p-5 backdrop-blur-[10px]">
    <div class="profile__identity flex items-center gap-4">
      <div
        class="profile__avatar relative flex size-[72px] flex-none items-center justify-center rounded-[20px] bg-[var(--blade-gradient)]">
        <img
          v-if="vm.avatarUrl"
          class="profile__avatar-img size-full rounded-[20px] object-cover"
          :src="vm.avatarUrl"
          :alt="vm.name" />
        <span v-else class="profile__initial font-cjk text-xl font-bold text-white">
          {{ vm.initial || '?' }}
        </span>
        <span
          class="profile__level absolute right-0 bottom-0 flex size-7 items-center justify-center rounded-full border-2 border-border-strong bg-app font-sans text-xs font-bold text-muted-foreground">
          {{ vm.level }}
        </span>
      </div>
      <div class="profile__name-block flex min-w-0 flex-1 flex-col gap-2">
        <div class="profile__name-row flex min-w-0 items-center gap-2">
          <span
            class="profile__name overflow-hidden text-ellipsis whitespace-nowrap font-sans text-xl font-bold text-foreground">
            {{ vm.name }}
          </span>
          <span v-if="vm.tagLine" class="profile__tag font-sans text-sm text-subtle">
            #{{ vm.tagLine }}
          </span>
        </div>
        <div class="profile__chips flex flex-wrap gap-2">
          <Chip icon="server" :text="vm.platformName || '未知大区'" />
          <Chip icon="history" :text="`${vm.updatedText}更新`" />
          <!-- 好友在线数是「我的」，看别人时不显示 -->
          <Chip v-if="!vm.viewingOther" icon="users" :text="vm.friendsOnlineText" />
        </div>
      </div>
      <div class="profile__actions flex items-center gap-2">
        <button
          class="profile__refresh flex h-[38px] items-center gap-[7px] rounded-md bg-[var(--blade)] px-4 font-cjk text-xs font-semibold text-white transition-[filter] duration-150 ease-[cubic-bezier(.25,.1,.25,1)] hover:brightness-[1.08] disabled:opacity-[0.6]"
          type="button"
          :disabled="vm.refreshing || vm.disconnected"
          @click="emit('refresh')">
          <AppIcon name="refresh-cw" :size="15" />
          <span>刷新战绩</span>
        </button>
        <button
          class="profile__more flex size-[38px] items-center justify-center rounded-md border border-border bg-elevated text-muted-foreground"
          type="button">
          <AppIcon name="ellipsis" :size="16" />
        </button>
      </div>
    </div>

    <span class="profile__divider h-px bg-border" />

    <div class="profile__stats flex items-center gap-5">
      <div class="profile__winrate flex items-center gap-[14px]">
        <WinRateDonut
          :percent="vm.summary.percent"
          :tone="vm.summary.percent >= 50 ? 'win' : 'loss'" />
        <div class="profile__wr-info flex flex-col gap-1">
          <span class="profile__wr-label font-cjk text-xs text-subtle">
            近 {{ vm.gamesCount }} 场
          </span>
          <span class="profile__wr-value font-cjk text-xs font-semibold text-foreground">
            {{ vm.summary.wins }} 胜 {{ vm.summary.losses }} 负
          </span>
          <span v-if="vm.summary.trend" class="profile__wr-trend font-cjk text-xs text-win">
            {{ vm.summary.trend }}
          </span>
        </div>
      </div>

      <span class="profile__vdivider h-[52px] w-px bg-border" />

      <div
        v-for="card in vm.rankCards"
        :key="card.queue"
        class="rank-card flex min-w-0 flex-1 items-center gap-3 rounded-lg bg-elevated px-[14px] py-3">
        <div
          class="rank-card__emblem flex size-[51.1px] flex-none items-center justify-center overflow-hidden rounded-[14.4px] bg-accent-soft text-accent-strong">
          <img
            v-if="card.emblem && !failedEmblems[card.emblem]"
            class="size-full object-contain"
            :src="card.emblem"
            alt=""
            @error="markEmblemFailed(card.emblem)" />
          <AppIcon v-else name="shield" :size="24.4" />
        </div>
        <div class="rank-card__info flex min-w-0 flex-1 flex-col gap-[3px]">
          <span class="rank-card__queue font-cjk text-xs text-subtle">{{ card.queue }}</span>
          <span class="rank-card__tier font-cjk text-base font-bold text-foreground">
            {{ card.tier }}
          </span>
          <span class="rank-card__record font-sans text-xs text-muted-foreground">
            {{ card.record }}
          </span>
        </div>
        <div class="rank-card__lp flex flex-col items-end gap-0.5">
          <span class="rank-card__lp-value font-sans text-sm font-bold text-accent-strong">
            {{ card.lp }}
          </span>
          <!-- 他人模式的 LP 拿不到（ranked-stats 对别人 500、对自己返回 NA），
               这时值是 '—'，就别再挂一个孤零零的 LP 单位 -->
          <span
            v-if="typeof card.lp === 'number'"
            class="rank-card__lp-label font-sans text-xs text-subtle">
            LP
          </span>
        </div>
      </div>
    </div>
  </section>
</template>

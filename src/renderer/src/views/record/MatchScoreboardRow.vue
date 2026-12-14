<script setup lang="ts">
/**
 * 记分板的一行（设计稿 MatchDetail · 概览）：英雄/双招/符文/KDA/伤害/补刀/经济/装备。
 *
 * 样式全部工具类化（原来 312 行 scoped CSS）。几个不能照抄成「基础类 + 覆盖类」的地方：
 * - 伤害条三段（物理/魔法/真实）与「承受伤害」那一行的三段用**不同元素**：承受行的段要
 *   `bg-subtle`，所以它不挂颜色类，否则会因 CSS 顺序两条 `bg-*` 打架；
 * - 补刀/经济的值是白字、经济那一列是金色，也是各自元素各写一份；
 * - 自己是自己那行（`.player--me`）底色 `bg-accent-soft`，但 hover 的 `hover:bg-accent`
 *   选择器更具体，仍然会亮 —— 跟原来的 `:hover` 优先级表现一致。
 */
import type { ScoreboardPlayer } from '@renderer/views/match/types'

export interface ScoreboardRowVm {
  player: ScoreboardPlayer
  isMe: boolean
  kda: [string, string, string]
  ratio: string
}

defineProps<{ vm: ScoreboardRowVm }>()
const emit = defineEmits<{ open: [player: ScoreboardPlayer] }>()
</script>

<template>
  <div
    class="player flex h-[51px] cursor-pointer items-center gap-2 rounded-md px-2 transition-[background] duration-150 ease-[cubic-bezier(.25,.1,.25,1)] hover:bg-accent"
    :class="{ 'player--me bg-accent-soft': vm.isMe }"
    :title="`查看 ${vm.player.name} 的对局记录`"
    @click="emit('open', vm.player)">
    <div class="player__id flex min-w-0 flex-1 items-center gap-[7px]">
      <span
        class="avatar relative flex h-[39px] w-[38px] flex-none items-center justify-center overflow-hidden rounded-[9px] bg-slot">
        <img
          v-if="vm.player.championIcon"
          :src="vm.player.championIcon"
          class="size-full object-cover"
          alt="" />
        <span v-else class="avatar__initial font-cjk text-sm font-bold text-white">
          {{ vm.player.initial }}
        </span>
        <i
          class="avatar__lv absolute right-0 bottom-0 h-[14px] min-w-[18px] rounded-tl-[4px] bg-[#0a0d13cc] px-0.5 text-center font-sans text-xs leading-[14px] text-white not-italic">
          {{ vm.player.level }}
        </i>
      </span>
      <span class="cfg flex flex-none flex-row items-center gap-[3px]">
        <span class="cfg__col flex flex-col items-center gap-0.5">
          <i
            v-for="(icon, index) in vm.player.spellIcons"
            :key="index"
            class="cfg__spell inline-flex size-4 flex-none items-center justify-center overflow-hidden rounded-[3px] bg-slot">
            <img v-if="icon" :src="icon" class="size-full object-cover" alt="" />
          </i>
        </span>
        <span class="cfg__col flex flex-col items-center gap-0.5">
          <i
            class="cfg__rune cfg__rune--k inline-flex size-[13px] flex-none items-center justify-center overflow-hidden rounded-full bg-slot"
            :style="{ background: vm.player.keystoneRune?.tone ?? 'var(--slot)' }">
            <img
              v-if="vm.player.keystoneRune?.icon"
              :src="vm.player.keystoneRune.icon"
              class="size-full object-cover"
              alt="" />
          </i>
          <i
            class="cfg__rune inline-flex size-[13px] flex-none items-center justify-center overflow-hidden rounded-full bg-slot"
            :style="{ background: vm.player.subRune?.tone ?? 'var(--slot)' }">
            <img
              v-if="vm.player.subRune?.icon"
              :src="vm.player.subRune.icon"
              class="size-full object-cover"
              alt="" />
          </i>
        </span>
      </span>
      <span class="names flex min-w-0 flex-col gap-px">
        <span
          class="names__name overflow-hidden text-ellipsis whitespace-nowrap font-cjk text-xs"
          :class="vm.isMe ? 'font-semibold text-accent-strong' : 'text-foreground'">
          {{ vm.player.name }}
        </span>
        <span class="names__rank font-cjk text-xs text-subtle">{{ vm.player.rank }}</span>
      </span>
    </div>

    <div class="cell cell--kda flex w-[117px] flex-none flex-col justify-center gap-px">
      <span class="kda-row flex items-baseline gap-0.5 font-sans text-xs text-foreground">
        <b class="text-gold">{{ vm.kda[0] }}</b>
        <span class="kda-sep text-subtle">/</span>
        <b class="kda-death text-loss">{{ vm.kda[1] }}</b>
        <span class="kda-sep text-subtle">/</span>
        <b class="text-foreground">{{ vm.kda[2] }}</b>
      </span>
      <span class="kda-sub whitespace-nowrap font-cjk text-xs text-subtle">
        KDA {{ vm.ratio }} · 参团 {{ vm.player.participation }}%
      </span>
    </div>

    <div class="cell cell--dmg flex w-[209px] flex-none flex-col justify-center gap-[3px]">
      <div
        class="dmg flex items-center gap-[6px]"
        :title="`对英雄造成的伤害 ${vm.player.damageText}（条长 = 相对全队最高伤害的占比）`">
        <span class="dmg__num w-[34px] flex-none text-right font-sans text-xs text-[var(--badge-red-fg)]">
          {{ vm.player.damageText }}
        </span>
        <i class="dmg__bar flex h-1 flex-1 overflow-hidden rounded-[2px] bg-hover">
          <b
            class="dmg__seg dmg__seg--phys block h-full flex-none bg-[#e05568]"
            :style="{
              width: `${vm.player.damagePercent * (vm.player.damageParts.physical / 100)}%`
            }" />
          <b
            class="dmg__seg dmg__seg--magic block h-full flex-none bg-[#4c8dff]"
            :style="{
              width: `${vm.player.damagePercent * (vm.player.damageParts.magic / 100)}%`
            }" />
          <b
            class="dmg__seg dmg__seg--true block h-full flex-none bg-white"
            :style="{
              width: `${vm.player.damagePercent * (vm.player.damageParts.true / 100)}%`
            }" />
        </i>
      </div>
      <div
        class="dmg dmg--taken flex items-center gap-[6px]"
        :title="`承受的伤害 ${vm.player.damageTakenText}（条长 = 相对全队最高承受的占比，与上面那条不可比）`">
        <span
          class="dmg__num dmg__num--taken w-[34px] flex-none text-right font-sans text-xs text-muted-foreground">
          {{ vm.player.damageTakenText }}
        </span>
        <i class="dmg__bar flex h-1 flex-1 overflow-hidden rounded-[2px] bg-hover">
          <b
            class="dmg__seg dmg__seg--phys block h-full flex-none bg-subtle"
            :style="{
              width: `${vm.player.damageTakenPercent * (vm.player.takenParts.physical / 100)}%`
            }" />
          <b
            class="dmg__seg dmg__seg--magic block h-full flex-none bg-subtle"
            :style="{
              width: `${vm.player.damageTakenPercent * (vm.player.takenParts.magic / 100)}%`
            }" />
          <b
            class="dmg__seg dmg__seg--true block h-full flex-none bg-subtle"
            :style="{
              width: `${vm.player.damageTakenPercent * (vm.player.takenParts.true / 100)}%`
            }" />
        </i>
      </div>
    </div>

    <div class="cell cell--cs flex w-[71px] flex-none flex-col items-end justify-center gap-px">
      <span class="cell__main font-sans text-xs text-foreground">{{ vm.player.cs }}</span>
      <span class="cell__sub font-cjk text-xs text-subtle">{{ vm.player.csPerMin }}</span>
    </div>

    <div class="cell cell--gold flex w-[82px] flex-none flex-col items-end justify-center gap-px">
      <span class="cell__main font-sans text-xs text-gold">{{ vm.player.goldText }}</span>
      <span class="cell__sub font-cjk text-xs text-subtle">{{ vm.player.goldPerMin }}</span>
    </div>

    <div class="items flex w-[160px] flex-none gap-0.5">
      <i
        v-for="(icon, index) in vm.player.items"
        :key="index"
        class="item flex size-5 items-center justify-center overflow-hidden rounded-[4px] bg-slot">
        <img v-if="icon" :src="icon" class="size-full object-cover" alt="" />
      </i>
      <i
        class="item item--trinket ml-0.5 flex size-5 items-center justify-center overflow-hidden rounded-[4px] bg-slot [outline:1px_solid_var(--border)]">
        <img
          v-if="vm.player.trinket"
          :src="vm.player.trinket"
          class="size-full object-cover"
          alt="" />
      </i>
    </div>
  </div>
</template>

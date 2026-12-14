<script setup lang="ts">
/**
 * 记分板的一队（设计稿 MatchDetail · 概览）：表头（胜负/团队 KDA/总经济/禁用）+ 战略点 + 5 行。
 *
 * 样式全部工具类化（原来 175 行 scoped CSS）。三处容易踩的：
 * - 队伍底色深色是设计稿的 `#1A2230`（正好等于 `--bg-elevated`），必须用 token：
 *   写死 `#1A2230` 会让浅色主题整块变成黑底；
 * - 战略点/禁用的图标颜色跟队伍走（蓝队 `text-win`、红队 `text-loss`），按 `teamId === 100` 二选一；
 * - 「+N」那枚禁用角标与普通禁用块共用 `.ban`，但它没有底色，所以不能把 `bg-slot` 留在基础类里
 *   （同属性谁赢由 CSS 顺序决定），单独写一份不带底色的类串。
 */
import AppIcon from '@renderer/components/AppIcon.vue'
import MatchScoreboardRow from './MatchScoreboardRow.vue'
import type { ScoreboardPlayer, TeamBlock } from '@renderer/views/match/types'
import type { ScoreboardRowVm } from './MatchScoreboardRow.vue'

export interface TeamBlockVm {
  team: TeamBlock
  teamKdaText: string
  visibleBans: TeamBlock['bans']
  extraBans: number
  rowVmOf: (player: ScoreboardPlayer) => ScoreboardRowVm
}

defineProps<{ vm: TeamBlockVm }>()
const emit = defineEmits<{ open: [player: ScoreboardPlayer] }>()
</script>

<template>
  <section
    class="team flex flex-col gap-1 overflow-hidden rounded-md border bg-elevated"
    :class="vm.team.win ? 'team--win border-win' : 'team--loss border-loss'">
    <header
      class="team__head flex h-[42px] items-center gap-2 rounded-t-md bg-elevated px-2"
      :class="vm.team.win ? 'team__head--win' : 'team__head--loss'">
      <i
        class="team__bar h-5 w-1 flex-none rounded-[2px]"
        :class="vm.team.win ? 'team__bar--win bg-win' : 'team__bar--loss bg-loss'" />
      <span class="team__name font-cjk text-xs font-semibold text-foreground">
        {{ vm.team.name }}
      </span>
      <span
        class="team__result rounded-sm px-2 py-px font-cjk text-xs font-semibold text-white"
        :class="vm.team.win ? 'is-win bg-win' : 'is-loss bg-loss'">
        {{ vm.team.win ? '胜利' : '失败' }}
      </span>
      <span class="team__kda font-sans text-xs text-muted-foreground">
        团队 {{ vm.teamKdaText }}
      </span>
      <span class="team__gold font-sans text-xs text-gold">总经济 {{ vm.team.goldText }}</span>
      <span v-if="vm.team.bans.length" class="team__bans ml-auto flex items-center gap-[3px]">
        <span class="team__bans-label font-cjk text-xs text-subtle">禁用</span>
        <i
          v-for="ban in vm.visibleBans"
          :key="ban.championId"
          class="ban inline-flex size-[22px] flex-none items-center justify-center overflow-hidden rounded-[4px] bg-slot"
          :title="ban.name">
          <img
            v-if="ban.icon"
            :src="ban.icon"
            class="size-full object-cover grayscale opacity-70"
            alt="" />
        </i>
        <span
          v-if="vm.extraBans"
          class="ban ban--more inline-flex h-[22px] w-auto flex-none items-center justify-center overflow-hidden rounded-[4px] bg-transparent px-[5px] font-sans text-xs text-subtle">
          +{{ vm.extraBans }}
        </span>
      </span>
    </header>

    <div
      class="team__objectives flex h-[26px] items-center gap-[10px] rounded-b-md border border-t-0 bg-panel px-2">
      <span class="objectives__label font-cjk text-xs text-subtle">战略点</span>
      <span
        v-for="cell in vm.team.objectives"
        :key="cell.label"
        class="obj inline-flex items-center gap-[3px] font-sans text-xs font-semibold text-foreground"
        :class="vm.team.teamId === 100 ? 'obj--blue' : 'obj--red'"
        :title="cell.label">
        <AppIcon
          :name="cell.icon"
          :size="13"
          class="obj__icon"
          :class="vm.team.teamId === 100 ? 'text-win' : 'text-loss'" />
        <b class="font-sans text-xs text-foreground">{{ cell.count }}</b>
      </span>
      <span v-if="vm.team.firstText" class="objectives__first ml-auto font-cjk text-xs text-subtle">
        {{ vm.team.firstText }}
      </span>
    </div>

    <MatchScoreboardRow
      v-for="player in vm.team.players"
      :key="player.participantId"
      :vm="vm.rowVmOf(player)"
      @open="emit('open', $event)" />
  </section>
</template>

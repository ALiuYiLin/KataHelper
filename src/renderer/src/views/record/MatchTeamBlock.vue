<script setup lang="ts">
/** 记分板的一队（设计稿 MatchDetail · 概览）：表头（胜负/团队 KDA/总经济/禁用）+ 战略点 + 5 行。 */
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
  <section class="team" :class="vm.team.win ? 'team--win' : 'team--loss'">
    <header class="team__head" :class="vm.team.win ? 'team__head--win' : 'team__head--loss'">
      <i class="team__bar" :class="vm.team.win ? 'team__bar--win' : 'team__bar--loss'" />
      <span class="team__name">{{ vm.team.name }}</span>
      <span class="team__result" :class="vm.team.win ? 'is-win' : 'is-loss'">
        {{ vm.team.win ? '胜利' : '失败' }}
      </span>
      <span class="team__kda">团队 {{ vm.teamKdaText }}</span>
      <span class="team__gold">总经济 {{ vm.team.goldText }}</span>
      <span v-if="vm.team.bans.length" class="team__bans">
        <span class="team__bans-label">禁用</span>
        <i v-for="ban in vm.visibleBans" :key="ban.championId" class="ban" :title="ban.name">
          <img v-if="ban.icon" :src="ban.icon" alt="" />
        </i>
        <span v-if="vm.extraBans" class="ban ban--more">+{{ vm.extraBans }}</span>
      </span>
    </header>

    <div class="team__objectives">
      <span class="objectives__label">战略点</span>
      <span
        v-for="cell in vm.team.objectives"
        :key="cell.label"
        class="obj"
        :class="vm.team.teamId === 100 ? 'obj--blue' : 'obj--red'"
        :title="cell.label">
        <AppIcon :name="cell.icon" :size="13" class="obj__icon" />
        <b>{{ cell.count }}</b>
      </span>
      <span v-if="vm.team.firstText" class="objectives__first">{{ vm.team.firstText }}</span>
    </div>

    <MatchScoreboardRow
      v-for="player in vm.team.players"
      :key="player.participantId"
      :vm="vm.rowVmOf(player)"
      @open="emit('open', $event)" />
  </section>
</template>

<style scoped>
/* 设计稿 Team 容器：底色 #1A2230 + 队伍色 1.1px 描边 */
.team {
  display: flex;
  flex-direction: column;
  gap: 4px;
  border-radius: var(--r-md);
  /* 设计稿 Team 底色 #1A2230（注意 --bg-panel 是 #141A25，不同） */
  background: #1a2230;
  border: 1px solid var(--border);
  overflow: hidden;
}
.team--win {
  border-color: var(--win);
}
.team--loss {
  border-color: var(--loss);
}

/* 设计稿 TeamHead 高 42.2，左侧 4.4×20 竖条 + 实心 Result pill */
.team__bar {
  flex: none;
  width: 4px;
  height: 20px;
  border-radius: 2px;
}

.team__bar--win {
  background: var(--win);
}

.team__bar--loss {
  background: var(--loss);
}

.team__head {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 42px;
  padding: 0 8px;
  border-radius: var(--r-md) var(--r-md) 0 0;
  background: var(--bg-elevated);
}

.team__name {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-primary);
}

.team__result {
  /* 设计稿 Result 是实色块 + 白字 */
  padding: 1px 8px;
  border-radius: var(--r-sm);
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  font-weight: 600;
}

.team__result.is-win {
  background: var(--win);
  color: #fff;
}

.team__result.is-loss {
  background: var(--loss);
  color: #fff;
}

.team__kda,
.team__gold {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
}

.team__gold {
  color: var(--accent-gold);
}

.team__bans {
  display: flex;
  align-items: center;
  gap: 3px;
  margin-left: auto;
}

.team__bans-label {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

/* 设计稿 Ban 22.2×22.2、opacity 0.42 */
.ban {
  /* 关键：禁用行是 flex，不加 flex:none 会被压到 19.9（设计 22.2） */
  flex: none;
  width: 22px;
  height: 22px;
  border-radius: 4px;
  overflow: hidden;
  background: var(--slot);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.ban img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  filter: grayscale(1);
  opacity: 0.7;
}

.ban--more {
  width: auto;
  padding: 0 5px;
  background: transparent;
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

.team__objectives {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 26px;
  padding: 0 8px;
  border-radius: 0 0 var(--r-md) var(--r-md);
  background: var(--bg-panel);
  border: 1px solid var(--border);
  border-top: none;
}

.objectives__label {
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}

/* 设计稿 i7WJ81 Objectives：图标用队伍色（蓝 #35C08A / 红 #E05568），数字是白字 */
.obj {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--text-primary);
}
.obj--blue .obj__icon {
  color: var(--win);
}
.obj--red .obj__icon {
  color: var(--loss);
}

.obj b {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-primary);
}

.objectives__first {
  margin-left: auto;
  font-family: var(--font-cn);
  font-size: var(--fs-xs);
  color: var(--text-muted);
}
</style>

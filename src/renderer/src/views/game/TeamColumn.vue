<script setup lang="ts">
import { computed, ref } from 'vue'
import Avatar from '@renderer/components/ui/Avatar.vue'
import { useChampionStore } from '@renderer/store/champion'
import { useSummonerStore } from '@renderer/store/summoner'
import { getChampionIconUrl } from '@renderer/utils'
import type { ChampRef, MockPlayer, MockTeam } from './mock'

/**
 * 英雄引用 → 展示用数据。
 * 英雄列表与图标是**真实数据**（DDragon，connect 时已填进 useChampionStore），
 * 拿到就用真名 / 真图标，拿不到才回落到设计稿里的文案。
 * 查不到时返回 undefined，避免拼出 `undefined.png`。
 */
function champOf(ref: ChampRef): { name: string; initial: string; icon?: string } | undefined {
  const store = useChampionStore()
  const all = Object.values(store.champions ?? {}) as { key: string; id: string; name: string }[]
  const hit =
    (ref.id !== undefined ? all.find((item) => String(item.key) === String(ref.id)) : undefined) ??
    (ref.name ? all.find((item) => item.name === ref.name) : undefined)
  if (hit) {
    return {
      name: hit.name,
      initial: hit.name.slice(0, 1),
      icon: getChampionIconUrl(Number(hit.key))
    }
  }
  if (!ref.name) return undefined
  return { name: ref.name, initial: ref.name.slice(0, 1) }
}

function champName(ref?: ChampRef): string {
  return (ref ? champOf(ref)?.name : '') || '?'
}

const props = defineProps<{
  team: MockTeam
  /** 禁选总数（设计稿：已禁用 5 / 10） */
  banTotal: number
}>()

const summoner = useSummonerStore()

/** 本机召唤师用真实数据（名字 / 段位），其余玩家没有数据源，用设计稿的 mock */
function playerName(player: MockPlayer): string {
  if (player.me && summoner.gameName) return summoner.gameName
  return player.name
}

/** 本机召唤师：mock 里没有段位时用 store 里真实的排位信息 */
function playerRank(player: MockPlayer): string {
  if (player.me && !player.rank) return summoner.soloLabel
  return player.rank ?? '未定级'
}

/** 设计稿里胜率低于 50% 用红色（「胜率 49%」那一行） */
function lowWinRate(text?: string): boolean {
  if (!text) return false
  const value = Number.parseInt(text.replace(/[^\d]/g, ''), 10)
  return Number.isFinite(value) && value < 50
}

const banNames = computed(() => props.team.bans.map((ban) => champName(ban)))
/** 设计稿里禁选方块只显示首字，悬停时给出完整英雄名 */
const hoveredBan = ref(-1)
</script>

<template>
  <section class="team" :class="`team--${team.side}`">
    <header class="team__head">
      <span class="team__bar" />
      <span class="team__name">{{ team.name }}</span>
      <span class="team__badge">{{ team.badge }}</span>
      <span class="team__flex" />
      <span class="team__ban-label">已禁用 {{ team.bans.length }} / {{ banTotal }}</span>
    </header>

    <div class="team__players">
      <div
        v-for="player in team.players"
        :key="`${player.order}-${player.name}`"
        class="player"
        :class="{ 'player--me': player.me }">
        <div class="player__slot">
          <Avatar
            :size="44"
            :radius="12"
            :initial="champName(player.pick)"
            :src="player.pick ? champOf(player.pick)?.icon : undefined"
            :color="player.pick ? 'var(--slot)' : 'var(--bg-app)'"
            :alt="champName(player.pick)" />
          <span class="player__order">{{ player.order }}</span>
        </div>

        <div class="player__info">
          <div class="player__name-row">
            <span class="player__name">{{ playerName(player) }}</span>
            <span v-if="player.me" class="player__tag player__tag--me">你</span>
            <span v-else-if="player.tag" class="player__tag">{{ player.tag }}</span>
          </div>
          <div class="player__rank-row">
            <span class="player__rank">{{ playerRank(player) }}</span>
            <span
              v-if="player.winRate"
              class="player__wr"
              :class="lowWinRate(player.winRate) ? 'player__wr--low' : ''">
              {{ player.winRate }}
            </span>
          </div>
        </div>

        <div class="player__mains">
          <span
            v-for="(main, index) in player.mains"
            :key="`${main.name}-${index}`"
            class="player__main"
            :title="champName(main)">
            {{ champOf(main)?.initial ?? '?' }}
          </span>
        </div>

        <div class="player__form">
          <span
            v-for="(win, index) in player.form"
            :key="index"
            class="player__dot"
            :class="win ? 'player__dot--win' : 'player__dot--loss'" />
        </div>
      </div>
    </div>

    <div class="bans">
      <div class="bans__head">
        <span class="bans__title">已禁用英雄</span>
        <span class="bans__flex" />
        <span
          class="bans__versus"
          :class="team.side === 'blue' ? 'bans__versus--red' : 'bans__versus--blade'">
          对手禁选
        </span>
      </div>
      <div class="bans__list">
        <div
          v-for="(ban, index) in team.bans"
          :key="`${ban.name}-${index}`"
          class="ban"
          :title="banNames[index]"
          @mouseenter="hoveredBan = index"
          @mouseleave="hoveredBan = -1">
          <Avatar
            :size="30"
            :radius="9"
            :initial="banNames[index].slice(0, 1) || '?'"
            :src="champOf(ban)?.icon"
            color="var(--slot)"
            :alt="banNames[index]" />
          <span v-if="hoveredBan === index" class="ban__name">{{ banNames[index] }}</span>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.team {
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 18px;
  border-radius: var(--r-xl);
  background: var(--glass);
  border: 1px solid var(--border);
}
.team__head {
  flex: none;
  display: flex;
  align-items: center;
  gap: 10px;
}
.team__bar {
  width: 4px;
  height: 20px;
  border-radius: 2px;
  background: var(--blade);
}
.team--red .team__bar {
  background: var(--loss);
}
.team__name {
  font-family: var(--font-cn);
  font-size: 15px;
  font-weight: 700;
  color: var(--text-primary);
}
.team__badge {
  padding: 3px 8px;
  border-radius: 6px;
  background: var(--blade-soft);
  color: var(--blade-strong);
  font-family: var(--font-cn);
  font-size: 10px;
  font-weight: 600;
}
.team--red .team__badge {
  background: var(--loss-soft);
  color: var(--loss);
}
.team__flex {
  flex: 1;
}
.team__ban-label {
  font-family: var(--font-cn);
  font-size: 10px;
  color: var(--text-muted);
}

.team__players {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
  overflow-y: auto;
}
.player {
  flex: none;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  border-radius: 12px;
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  min-width: 0;
}
.player--me {
  background: var(--blade-soft);
  border-color: var(--blade);
}
.player__slot {
  position: relative;
  flex: none;
  width: 44px;
  height: 44px;
}
.player__order {
  position: absolute;
  right: -4px;
  bottom: -4px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--bg-app);
  border: 1px solid var(--border-strong);
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: var(--font-body);
  font-size: 9px;
  font-weight: 700;
  color: var(--text-secondary);
}
.player__info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.player__name-row {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.player__name {
  font-family: var(--font-body);
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.player__tag {
  flex: none;
  padding: 2px 6px;
  border-radius: 5px;
  background: var(--bg-hover);
  color: var(--text-secondary);
  font-family: var(--font-cn);
  font-size: 9px;
  font-weight: 600;
}
.player__tag--me {
  background: var(--blade);
  color: #fff;
}
.player__rank-row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.player__rank {
  font-family: var(--font-cn);
  font-size: 11px;
  color: var(--text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.player__wr {
  flex: none;
  font-family: var(--font-cn);
  font-size: 11px;
  color: var(--win);
}
.player__wr--low {
  color: var(--loss);
}
.player__mains {
  flex: none;
  display: flex;
  gap: 4px;
}
.player__main {
  width: 24px;
  height: 24px;
  border-radius: 7px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--bg-hover);
  color: #fff;
  font-family: var(--font-cn);
  font-size: 11px;
  font-weight: 700;
}
.player__form {
  flex: none;
  display: flex;
  align-items: center;
  gap: 4px;
}
.player__dot {
  width: 8px;
  height: 12px;
  border-radius: 3px;
}
.player__dot--win {
  background: var(--win);
}
.player__dot--loss {
  background: var(--loss);
}

.bans {
  flex: none;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 12px;
  background: var(--bg-elevated);
}
.bans__head {
  display: flex;
  align-items: center;
  gap: 8px;
}
.bans__title {
  font-family: var(--font-cn);
  font-size: 11px;
  font-weight: 600;
  color: var(--text-secondary);
}
.bans__flex {
  flex: 1;
}
.bans__versus {
  font-family: var(--font-cn);
  font-size: 10px;
}
.bans__versus--red {
  color: var(--loss);
}
.bans__versus--blade {
  color: var(--blade-strong);
}
.bans__list {
  display: flex;
  gap: 6px;
}
.ban {
  position: relative;
  flex: 1;
  min-width: 0;
  display: flex;
  justify-content: center;
}
.ban__name {
  position: absolute;
  z-index: 2;
  top: 32px;
  left: 50%;
  transform: translateX(-50%);
  padding: 3px 7px;
  border-radius: 6px;
  background: var(--bg-app);
  border: 1px solid var(--border);
  font-family: var(--font-cn);
  font-size: 10px;
  color: var(--text-primary);
  white-space: nowrap;
}
</style>

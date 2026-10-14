<script setup lang="ts">
/**
 * 对局展开态（设计稿帧 i7WJ81 的 MatchDetail 面板）。
 *
 * 数据全部来自真实接口：`GET /lol-match-history/v1/games/{gameId}`
 * （实测返回**全部 10 人** + 双方 team 统计；注意列表接口只返回自己那一份）。
 *
 * 坑：`game.teams[].win` 是字符串 `"Win"` / `"Fail"`，不是布尔。
 */
import { computed, onMounted, ref } from 'vue'
import { getGameDetails } from '@renderer/api'
import { routerPush } from '@renderer/router'
import { getItemIconUrl } from '@renderer/store'
import { useChampionStore } from '@renderer/store/champion'
import type { Game, Participant, ParticipantIdentity } from '@renderer/types/match'
import { getChampionIconUrl } from '@renderer/utils'
import { kdaText } from '@renderer/utils/format'

const props = defineProps<{
  gameId: number
  myPuuid: string
}>()

const championStore = useChampionStore()

const game = ref<Game | null>(null)
const loading = ref(true)

const ITEM_SLOTS = 6
const TEAM_BLUE = 100

onMounted(async () => {
  try {
    game.value = await getGameDetails<Game>(props.gameId)
  } catch {
    game.value = null
  } finally {
    loading.value = false
  }
})

/** DDragon 里查英雄；查不到返回空（不要拼出 undefined.png） */
function champion(championId?: number): { name: string; icon: string } | null {
  if (!championId) return null
  const champions = (championStore.champions ?? {}) as Record<string, { key: string; name: string }>
  const hit = Object.values(champions).find((item) => String(item.key) === String(championId))
  if (!hit) return null
  return { name: hit.name, icon: getChampionIconUrl(championId) }
}

function playerOf(participant: Participant): ParticipantIdentity['player'] | undefined {
  return game.value?.participantIdentities?.find(
    (item) => item.participantId === participant.participantId
  )?.player
}

/**
 * 点记分板里的某一行 → 看那个人的战绩，用和入口同一套路由契约
 * `/record?puuid=<puuid>&name=<gameName>`（认不出 puuid 就不跳，不猜）。
 */
function openPlayerRecord(participant: Participant): void {
  const player = playerOf(participant)
  if (!player?.puuid) return
  routerPush({
    path: '/record',
    query: { puuid: player.puuid, name: player.gameName || player.summonerName || '' }
  })
}

/** 记分板行的 hover 提示（和「查看 TA 的战绩」文案一致） */
function playerTitle(participant: Participant): string {
  const name = playerOf(participant)?.gameName || playerOf(participant)?.summonerName
  return `查看 ${name || '该玩家'} 的对局记录`
}

function cs(participant: Participant): number {
  return (
    (participant.stats?.totalMinionsKilled ?? 0) + (participant.stats?.neutralMinionsKilled ?? 0)
  )
}

function items(participant: Participant): (string | null)[] {
  const stats = participant.stats
  const ids = [
    stats?.item0,
    stats?.item1,
    stats?.item2,
    stats?.item3,
    stats?.item4,
    stats?.item5,
    stats?.item6
  ]
  const slots: (string | null)[] = ids
    .slice(0, ITEM_SLOTS)
    .map((id) => (id ? getItemIconUrl(id) || null : null))
  while (slots.length < ITEM_SLOTS) slots.push(null)
  return slots
}

/** 我的那一份 */
const me = computed<Participant | undefined>(() =>
  game.value?.participants?.find((item) => playerOf(item)?.puuid === props.myPuuid)
)

const myTeamId = computed(() => me.value?.teamId ?? TEAM_BLUE)
const enemyTeamId = computed(() => (myTeamId.value === TEAM_BLUE ? 200 : TEAM_BLUE))

function teamParticipants(teamId: number): Participant[] {
  return (game.value?.participants ?? []).filter((item) => item.teamId === teamId)
}

function teamDamage(teamId: number): number {
  return teamParticipants(teamId).reduce(
    (sum, item) => sum + (item.stats?.totalDamageDealtToChampions ?? 0),
    0
  )
}

function teamKills(teamId: number): number {
  return teamParticipants(teamId).reduce((sum, item) => sum + (item.stats?.kills ?? 0), 0)
}

function teamWin(teamId: number): boolean {
  const team = game.value?.teams?.find((item) => item.teamId === teamId)
  if (team) return String(team.win).toLowerCase() === 'win'
  return Boolean(teamParticipants(teamId)[0]?.stats?.win)
}

function teamStat(teamId: number, key: 'dragonKills' | 'baronKills'): number {
  return game.value?.teams?.find((item) => item.teamId === teamId)?.[key] ?? 0
}

/** 32400 -> "32.4K"（设计稿里伤害都用一位小数的 K） */
function formatDamage(value: number): string {
  if (value >= 1000) return `${(value / 1000).toFixed(1)}K`
  return String(value)
}

/** 概要 6 项 */
const summary = computed(() => {
  const stats = me.value?.stats
  const kills = stats?.kills ?? 0
  const assists = stats?.assists ?? 0
  const totalKills = teamKills(myTeamId.value)
  const participation = totalKills ? Math.round(((kills + assists) / totalKills) * 100) : 0
  return [
    { label: '输出伤害', value: formatDamage(stats?.totalDamageDealtToChampions ?? 0) },
    { label: '承受伤害', value: formatDamage(stats?.totalDamageTaken ?? 0) },
    { label: '参团率', value: `${participation}%` },
    { label: '视野得分', value: String(stats?.visionScore ?? 0) },
    { label: '小龙', value: String(teamStat(myTeamId.value, 'dragonKills')) },
    { label: '大龙', value: String(teamStat(myTeamId.value, 'baronKills')) }
  ]
})

/** 伤害对比条 */
const damageBar = computed(() => {
  const mine = teamDamage(myTeamId.value)
  const theirs = teamDamage(enemyTeamId.value)
  const total = mine + theirs || 1
  return {
    mine,
    theirs,
    minePercent: (mine / total) * 100,
    theirsPercent: (theirs / total) * 100
  }
})

/** 双方队伍（蓝方恒为 teamId 100，和设计稿顺序一致） */
const teamColumns = computed(() =>
  [TEAM_BLUE, 200].map((teamId) => ({
    teamId,
    name: teamId === TEAM_BLUE ? '蓝色方' : '红色方',
    win: teamWin(teamId),
    players: teamParticipants(teamId)
  }))
)
</script>

<template>
  <div class="detail">
    <div v-if="loading" class="detail__loading">载入对局详情…</div>
    <template v-else-if="game">
      <!-- Summary -->
      <div class="summary">
        <template v-for="(item, index) in summary" :key="item.label">
          <span v-if="index > 0" class="summary__sep" />
          <div class="summary__stat">
            <span class="summary__label">{{ item.label }}</span>
            <span class="summary__value tnum">{{ item.value }}</span>
          </div>
        </template>
      </div>

      <!-- DamageBlock -->
      <div class="damage">
        <div class="damage__head">
          <span class="damage__title">伤害输出对比</span>
          <span class="damage__spacer" />
          <span class="damage__mine tnum">己方 {{ formatDamage(damageBar.mine) }}</span>
          <span class="damage__theirs tnum">对方 {{ formatDamage(damageBar.theirs) }}</span>
        </div>
        <div class="damage__bar">
          <div
            class="damage__seg damage__seg--mine"
            :style="{ width: `${damageBar.minePercent}%` }">
            <span>己方 {{ formatDamage(damageBar.mine) }}</span>
          </div>
          <div
            class="damage__seg damage__seg--theirs"
            :style="{ width: `${damageBar.theirsPercent}%` }">
            <span>对方 {{ formatDamage(damageBar.theirs) }}</span>
          </div>
        </div>
      </div>

      <!-- TeamsBlock -->
      <div class="teams">
        <div v-for="team in teamColumns" :key="team.teamId" class="team">
          <div class="team__head">
            <span class="team__dot" :class="team.win ? 'team__dot--win' : 'team__dot--loss'" />
            <span class="team__name">{{ team.name }}</span>
            <span class="team__spacer" />
            <span
              class="team__result"
              :class="team.win ? 'team__result--win' : 'team__result--loss'">
              {{ team.win ? '胜利' : '失败' }}
            </span>
          </div>
          <div
            v-for="participant in team.players"
            :key="participant.participantId"
            class="player"
            :class="{ 'player--me': playerOf(participant)?.puuid === myPuuid }"
            role="button"
            tabindex="0"
            :title="playerTitle(participant)"
            @click.stop="openPlayerRecord(participant)">
            <span class="player__avatar">
              <img
                v-if="champion(participant.championId)?.icon"
                :src="champion(participant.championId)?.icon"
                alt="" />
              <template v-else>
                {{ (champion(participant.championId)?.name ?? '?').slice(0, 1) }}
              </template>
            </span>
            <span class="player__name">{{ playerOf(participant)?.gameName || '未知玩家' }}</span>
            <span class="player__kda tnum">
              {{
                kdaText(
                  participant.stats?.kills,
                  participant.stats?.deaths,
                  participant.stats?.assists
                )
              }}
            </span>
            <span class="player__cs tnum">{{ cs(participant) }}</span>
            <span class="player__items">
              <span v-for="(item, index) in items(participant)" :key="index" class="player__item">
                <img v-if="item" :src="item" alt="" />
              </span>
            </span>
          </div>
        </div>
      </div>
    </template>
    <div v-else class="detail__loading">没有拿到这一局的详情</div>
  </div>
</template>

<style scoped>
/* 对应设计稿 MatchDetail：fill #0B0E14F2 + border + radius 14 + clip */
.detail {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 12px 16px;
  border-radius: var(--r-lg);
  background: var(--glass-deep);
  border: 1px solid var(--border);
  overflow: hidden;
}
.detail__loading {
  font-family: var(--font-cn);
  font-size: 12px;
  color: var(--text-muted);
  padding: 6px 0;
}

/* ---------- Summary ---------- */
.summary {
  display: flex;
  align-items: center;
}
.summary__sep {
  flex: none;
  width: 1px;
  height: 30px;
  background: var(--border);
}
.summary__stat {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 0 14px 0 0;
}
.summary__stat:first-child {
  padding-left: 0;
}
.summary__label {
  font-family: var(--font-cn);
  font-size: 10px;
  color: var(--text-muted);
}
.summary__value {
  font-family: var(--font-body);
  font-size: 16px;
  font-weight: 700;
  color: var(--text-primary);
}

/* ---------- DamageBlock ---------- */
.damage {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.damage__head {
  display: flex;
  align-items: center;
}
.damage__title {
  font-family: var(--font-cn);
  font-size: 10px;
  color: var(--text-muted);
}
.damage__spacer {
  flex: 1;
}
.damage__mine {
  font-family: var(--font-body);
  font-size: 11px;
  font-weight: 600;
  color: var(--win);
}
.damage__theirs {
  font-family: var(--font-body);
  font-size: 11px;
  font-weight: 600;
  color: var(--loss);
  margin-left: 10px;
}
.damage__bar {
  display: flex;
  width: 100%;
  height: 20px;
  border-radius: 6px;
  overflow: hidden;
}
.damage__seg {
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 0;
  overflow: hidden;
}
.damage__seg span {
  font-family: var(--font-body);
  font-size: 10px;
  font-weight: 600;
  color: #fff;
  white-space: nowrap;
}
.damage__seg--mine {
  background: var(--win);
  opacity: 0.9;
}
.damage__seg--theirs {
  background: var(--loss);
  opacity: 0.72;
}

/* ---------- TeamsBlock ---------- */
.teams {
  display: flex;
  gap: 14px;
}
.team {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.team__head {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 6px 4px 6px;
}
.team__dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
}
.team__dot--win {
  background: var(--win);
}
.team__dot--loss {
  background: var(--loss);
}
.team__name {
  font-family: var(--font-cn);
  font-size: 11px;
  font-weight: 600;
  color: var(--text-primary);
}
.team__spacer {
  flex: 1;
}
.team__result {
  font-family: var(--font-cn);
  font-size: 10px;
  font-weight: 600;
}
.team__result--win {
  color: var(--win);
}
.team__result--loss {
  color: var(--loss);
}
.player {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 6px;
  border-radius: var(--r-sm);
  min-width: 0;
  cursor: pointer;
  transition: background 0.15s ease;
}
/* 点任意一行 → 看那个人的战绩（对局详情页记分板的同一个入口） */
.player:hover {
  background: var(--bg-hover);
}
.player--me {
  background: var(--blade-soft);
}
.player__avatar {
  flex: none;
  width: 24px;
  height: 24px;
  border-radius: 7px;
  background: #4a3b63;
  color: #fff;
  font-family: var(--font-cn);
  font-size: 11px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}
.player__avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.player__name {
  flex: 1;
  min-width: 0;
  font-family: var(--font-body);
  font-size: 11.5px;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.player--me .player__name {
  color: var(--blade-strong);
  font-weight: 600;
}
.player__kda {
  flex: none;
  width: 52px;
  text-align: right;
  font-family: var(--font-body);
  font-size: 10.5px;
  color: var(--text-secondary);
}
.player__cs {
  flex: none;
  width: 32px;
  text-align: right;
  font-family: var(--font-body);
  font-size: 10.5px;
  color: var(--text-muted);
}
.player__items {
  display: flex;
  gap: 2px;
  flex: none;
}
.player__item {
  width: 16px;
  height: 16px;
  border-radius: 4px;
  background: var(--slot);
  overflow: hidden;
}
.player__item img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
</style>

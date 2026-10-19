<script setup lang="ts">
/**
 * 「时间线」tab —— 设计稿 `gSxRz`（TabTimeline，324 高）。
 *
 * 左边是折线图（Head 20 + Plot 222 + Axis 12），右边 200 宽的 Side：
 * - **数据类型**：金币 / 补刀 / 经验 / 已造成英雄伤害 / 已承受伤害
 * - **显示**：团队合计 / 队伍平均
 *
 * 前三种数据类型来自 LCU `game-timelines` 的每分钟帧；
 * 后两种只有 **SGP 的 `damageStats`** 有 —— 没拉到时会提示并触发 `need-sgp`。
 */
import { computed, ref, watch } from 'vue'
import AppIcon from '@renderer/components/AppIcon.vue'
import StatusCard from '@renderer/components/ui/StatusCard.vue'
import MetricChart from './MetricChart.vue'
import type { MetricCurves, MetricKey, PlayerMetricMap } from './types'
import type { ScoreboardPlayer } from './types'

const props = defineProps<{
  metricCurves: MetricCurves
  /** 每位玩家各自的指标序列（设计稿「玩家（可多选对比曲线）」） */
  playerSeries?: PlayerMetricMap
  /** 10 位玩家（头像 + 名字），用于多选网格 */
  players?: ScoreboardPlayer[]
  hasTimeline: boolean
  eventCount: number
  /** SGP 是否已拉到（决定伤害两项能不能画） */
  damageReady: boolean
}>()

const emit = defineEmits<{ reload: []; 'need-sgp': [] }>()

interface MetricOption {
  key: MetricKey
  label: string
  /** Head 标题 */
  title: string
  /** 需要 SGP 才有数据 */
  needsSgp?: boolean
}

const METRICS: MetricOption[] = [
  { key: 'gold', label: '金币', title: '金币曲线（团队总金币）' },
  { key: 'cs', label: '补刀', title: '补刀曲线（团队总补刀）' },
  { key: 'xp', label: '经验', title: '经验曲线（团队总经验）' },
  {
    key: 'damageDealt',
    label: '已造成英雄伤害',
    title: '已造成英雄伤害（团队合计）',
    needsSgp: true
  },
  {
    key: 'damageTaken',
    label: '已承受伤害',
    title: '已承受伤害（团队合计）',
    needsSgp: true
  }
]

const metric = ref<MetricKey>('gold')

/**
 * 「显示」的 4 个开关（设计稿 gSxRz）：
 * - teamTotal：蓝/红**团队合计**两条主线
 * - teamAvg：两队平均（= 同时打开蓝队平均与红队平均）
 * - blueAvg / redAvg：单队平均线
 */
const show = ref({ teamTotal: true, blueAvg: false, redAvg: false })

/** 玩家多选（participantId） */
const selectedPlayers = ref<number[]>([])

/**
 * 玩家网格的数据源：优先用 `playerSeries`（里面已经带 championIcon / name / color），
 * `players` 只在序列还没算出来时兜底 —— 实测 `allPlayers` 的头像字段是空的。
 */
const playerList = computed<{ participantId: number; name: string; championIcon: string; initial: string }[]>(() => {
  const series = props.playerSeries?.gold ?? []
  if (series.length) {
    return series.map((item) => ({
      participantId: item.participantId,
      name: item.name,
      championIcon: item.championIcon,
      initial: item.name.slice(0, 1) || '?'
    }))
  }
  return (props.players ?? []).map((item) => ({
    participantId: item.participantId,
    name: item.name,
    championIcon: item.championIcon,
    initial: item.initial
  }))
})

const allSelected = computed(
  () => playerList.value.length > 0 && selectedPlayers.value.length === playerList.value.length
)

function toggleTeamAvg(): void {
  const next = !(show.value.blueAvg && show.value.redAvg)
  show.value = { ...show.value, blueAvg: next, redAvg: next }
}

function togglePlayer(participantId: number): void {
  const set = new Set(selectedPlayers.value)
  if (set.has(participantId)) set.delete(participantId)
  else set.add(participantId)
  selectedPlayers.value = [...set]
}

function toggleAllPlayers(): void {
  selectedPlayers.value = allSelected.value ? [] : playerList.value.map((p) => p.participantId)
}

/** 额外序列：两队平均线 + 选中玩家的曲线 */
const extraSeries = computed(() => {
  const list: { key: string; label: string; color: string; points: { minute: number; value: number }[] }[] = []
  const base = points.value
  if (show.value.blueAvg) {
    list.push({
      key: 'blue-avg',
      label: '蓝队平均',
      color: '#35c08a',
      points: base.map((p) => ({ minute: p.minute, value: p.blueAvg ?? 0 }))
    })
  }
  if (show.value.redAvg) {
    list.push({
      key: 'red-avg',
      label: '红队平均',
      color: '#e05568',
      points: base.map((p) => ({ minute: p.minute, value: p.redAvg ?? 0 }))
    })
  }
  const series = props.playerSeries?.[metric.value] ?? []
  for (const participantId of selectedPlayers.value) {
    const hit = series.find((s) => s.participantId === participantId)
    if (hit) list.push({ key: `p-${participantId}`, label: hit.name, color: hit.color, points: hit.points })
  }
  return list
})

const active = computed<MetricOption>(
  () => METRICS.find((item) => item.key === metric.value) ?? METRICS[0]
)
const points = computed(() => props.metricCurves[metric.value] ?? [])

/** 选了需要 SGP 的项目但还没有数据 → 让父组件去拉一次 */
function selectMetric(option: MetricOption): void {
  metric.value = option.key
  if (option.needsSgp && !props.damageReady) emit('need-sgp')
}

const emptySub = computed(
  () =>
    'LCU 的时间线接口（game-timelines）没有返回这一局的数据，曲线和事件流都依赖它。' +
    `这一局一共拿到 ${props.eventCount} 个事件。`
)

watch(
  () => props.damageReady,
  (ready) => {
    // SGP 拉回来之后，伤害曲线会自动出现（computed 依赖 metricCurves）
    if (ready && active.value.needsSgp) metric.value = active.value.key
  }
)
</script>

<template>
  <div class="timeline flex min-h-0 flex-col gap-[10px]">
    <template v-if="hasTimeline">
      <div class="timeline__body flex min-w-0 gap-[14px]">
        <MetricChart
          :points="points"
          :title="active.title"
          :extra-series="extraSeries"
          :show-teams="show.teamTotal"
          :height="247" />

        <aside
          class="side flex w-[222px] flex-none flex-col gap-[2px] rounded-[11.1px] border border-[#212a38] bg-[#1a2230] px-[15.6px] py-[11.1px]">
          <span class="side__label px-[6px] py-[2px] font-cjk text-xs text-subtle">数据类型</span>
          <button
            v-for="option in METRICS"
            :key="option.key"
            class="side__row flex h-[17px] min-h-[19px] cursor-pointer items-center gap-[7.8px] rounded-sm px-[6px] text-left hover:bg-accent"
            :class="
              option.key === metric
                ? 'side__row--active bg-accent text-foreground'
                : 'text-muted-foreground'
            "
            type="button"
            @click="selectMetric(option)">
            <span
              class="side__radio size-[13.3px] flex-none rounded-full"
              :class="option.key === metric ? 'side__radio--on bg-primary' : 'bg-[#2c3849]'" />
            <span class="side__text flex-1 truncate font-cjk text-xs">{{ option.label }}</span>
          </button>

          <span class="side__label side__label--gap mt-2 px-[6px] py-[2px] font-cjk text-xs text-subtle">显示</span>
          <button
            class="side__row flex h-[17px] min-h-[19px] cursor-pointer items-center gap-[7.8px] rounded-sm px-[6px] text-left text-muted-foreground hover:bg-accent"
            type="button"
            @click="show.teamTotal = !show.teamTotal">
            <span
              class="side__box inline-flex size-[13px] flex-none items-center justify-center rounded-[3px] border text-accent-strong"
              :class="show.teamTotal ? 'side__box--on border-primary bg-accent-soft' : 'border-border'">
              <AppIcon v-if="show.teamTotal" name="check" :size="9" />
            </span>
            <span class="side__text flex-1 truncate font-cjk text-xs">团队合计</span>
          </button>
          <button
            class="side__row flex h-[17px] min-h-[19px] cursor-pointer items-center gap-[7.8px] rounded-sm px-[6px] text-left text-muted-foreground hover:bg-accent"
            type="button"
            @click="toggleTeamAvg">
            <span
              class="side__box inline-flex size-[13px] flex-none items-center justify-center rounded-[3px] border text-accent-strong"
              :class="
                show.blueAvg && show.redAvg
                  ? 'side__box--on border-primary bg-accent-soft'
                  : 'border-border'
              ">
              <AppIcon v-if="show.blueAvg && show.redAvg" name="check" :size="9" />
            </span>
            <span class="side__text flex-1 truncate font-cjk text-xs">队伍平均</span>
          </button>
          <button
            class="side__row flex h-[17px] min-h-[19px] cursor-pointer items-center gap-[7.8px] rounded-sm px-[6px] text-left text-muted-foreground hover:bg-accent"
            type="button"
            @click="show.blueAvg = !show.blueAvg">
            <span
              class="side__box inline-flex size-[13px] flex-none items-center justify-center rounded-[3px] border text-accent-strong"
              :class="show.blueAvg ? 'side__box--on border-primary bg-accent-soft' : 'border-border'">
              <AppIcon v-if="show.blueAvg" name="check" :size="9" />
            </span>
            <span class="side__text flex-1 truncate font-cjk text-xs">蓝队平均</span>
          </button>
          <button
            class="side__row flex h-[17px] min-h-[19px] cursor-pointer items-center gap-[7.8px] rounded-sm px-[6px] text-left text-muted-foreground hover:bg-accent"
            type="button"
            @click="show.redAvg = !show.redAvg">
            <span
              class="side__box inline-flex size-[13px] flex-none items-center justify-center rounded-[3px] border text-accent-strong"
              :class="show.redAvg ? 'side__box--on border-primary bg-accent-soft' : 'border-border'">
              <AppIcon v-if="show.redAvg" name="check" :size="9" />
            </span>
            <span class="side__text flex-1 truncate font-cjk text-xs">红队平均</span>
          </button>

          <span class="side__divider my-1 h-[1.1px] bg-[#212a38]" />
          <span class="side__label px-[6px] py-[2px] font-cjk text-xs text-subtle">玩家（可多选对比曲线）</span>
          <button
            class="side__row flex h-[17px] min-h-[19px] cursor-pointer items-center gap-[7.8px] rounded-sm px-[6px] text-left text-muted-foreground hover:bg-accent"
            type="button"
            @click="toggleAllPlayers">
            <span
              class="side__box inline-flex size-[13px] flex-none items-center justify-center rounded-[3px] border text-accent-strong"
              :class="allSelected ? 'side__box--on border-primary bg-accent-soft' : 'border-border'">
              <AppIcon v-if="allSelected" name="check" :size="9" />
            </span>
            <span class="side__text flex-1 truncate font-cjk text-xs">全选（{{ playerList.length }} 人）</span>
          </button>
          <div class="side__grid mt-1 flex flex-wrap gap-[4.4px]">
            <button
              v-for="player in playerList"
              :key="player.participantId"
              class="side__avatar inline-flex size-[28.9px] cursor-pointer items-center justify-center overflow-hidden rounded-[18px] border-[1.7px] bg-slot p-0 font-sans text-[10px] text-muted-foreground [&_img]:size-full [&_img]:object-cover"
              :class="
                selectedPlayers.includes(player.participantId)
                  ? 'side__avatar--on border-primary'
                  : 'border-transparent'
              "
              type="button"
              :title="player.name"
              @click="togglePlayer(player.participantId)">
              <img v-if="player.championIcon" :src="player.championIcon" alt="" />
              <span v-else>{{ player.initial }}</span>
            </button>
          </div>
        </aside>
      </div>
    </template>

    <StatusCard
      v-else
      state="empty"
      title="这一局没有时间线数据"
      :sub="emptySub"
      @action="emit('reload')" />
  </div>
</template>

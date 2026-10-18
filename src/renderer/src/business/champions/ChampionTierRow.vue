<script setup lang="ts">
/** 英雄数据表的一行（设计稿 champions · TierTable 的 Row）。纯展示，数据由父组件给。 */
import Avatar from '@renderer/components/ui/Avatar.vue'
import type { ChampionRowVm } from './ChampionTierTable.vue'

defineProps<{ row: ChampionRowVm }>()
</script>

<template>
  <div class="tier-row">
    <div class="tier-row__rank col--rank">
      <span v-if="row.rank <= 3" class="rank-badge" :class="`rank-badge--${row.rank}`">
        {{ row.rank }}
      </span>
      <span v-else class="rank-text tnum">{{ row.rank }}</span>
    </div>

    <div class="tier-row__champ col--champ">
      <Avatar :size="38" :radius="11" :initial="row.initial" :src="row.icon" :alt="row.name" />
      <div class="tier-row__names">
        <span class="tier-row__name">{{ row.name }}</span>
        <span class="tier-row__title">{{ row.title }}</span>
      </div>
      <!-- 真实数据：LCU 熟练度（DDragon key 对齐 championId），不新增列，见下方 @container 说明 -->
      <span v-if="row.mastery" class="mastery">
        <span class="mastery__level">Lv.{{ row.mastery.level }}</span>
        <span class="mastery__points tnum">{{ row.mastery.points }}</span>
      </span>
    </div>

    <div class="tier-row__role col--role">
      <span class="role-chip" :class="`role-chip--${row.roleKey}`">
        {{ row.roleLabel }}
      </span>
    </div>

    <div class="tier-row__tier col--tier">
      <span class="tier-badge" :class="`tier-badge--${row.tier.toLowerCase()}`">
        {{ row.tier }}
      </span>
    </div>

    <div class="tier-row__num col--num">
      <span class="row-wr tnum">{{ row.winRate }}</span>
      <span
        v-if="row.delta"
        class="row-delta tnum"
        :class="row.deltaWin ? 'row-delta--win' : 'row-delta--loss'">
        {{ row.delta }}
      </span>
      <!-- 涨跌要本地至少两天的快照才算得出来，没有就如实显示占位符 -->
      <span v-else class="row-delta row-delta--muted" title="需要本地积累至少 2 天数据">—</span>
    </div>

    <div class="tier-row__num col--num">
      <span class="tnum">{{ row.pickRate }}</span>
    </div>
    <div class="tier-row__num col--num">
      <span class="tnum">{{ row.banRate }}</span>
    </div>
    <div class="tier-row__num col--games">
      <span
        class="tnum"
        :class="{
          'row-delta--win': row.rankChangeUp === true,
          'row-delta--loss': row.rankChangeUp === false
        }">
        {{ row.rankChangeText }}
      </span>
    </div>

    <div class="tier-row__spark col--spark">
      <span
        v-for="(bar, index) in row.spark"
        :key="index"
        class="spark-bar"
        :style="{ height: `${bar}px`, opacity: 0.35 + index * 0.13 }" />
      <span v-if="!row.spark.length" class="spark-empty" title="走势来自本地每日快照，需要几天数据">
        —
      </span>
    </div>
  </div>
</template>

<style scoped src="./champion-tier-row.css"></style>

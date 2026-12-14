<script setup lang="ts">
/** 战绩行右侧「整局 10 人」名单（设计稿 MatchRow · Roster）：蓝方一列 ｜ 竖线 ｜ 红方一列。 */
export interface RosterPlayerVm {
  icon?: string
  name: string
  isMe?: boolean
}

defineProps<{ blue: RosterPlayerVm[]; red: RosterPlayerVm[] }>()
</script>

<template>
  <div v-if="blue.length || red.length" class="mrow__roster">
    <div class="mrow__roster-col">
      <div v-for="(player, index) in blue" :key="`b${index}`" class="mrow__roster-row">
        <span class="mrow__roster-av">
          <img v-if="!!player.icon" :src="player.icon" alt="" />
        </span>
        <span class="mrow__roster-name" :class="{ 'mrow__roster-name--me': player.isMe }" :title="player.name">{{ player.name }}</span>
      </div>
    </div>
    <span class="mrow__roster-div" />
    <div class="mrow__roster-col">
      <div v-for="(player, index) in red" :key="`r${index}`" class="mrow__roster-row">
        <span class="mrow__roster-av">
          <img v-if="!!player.icon" :src="player.icon" alt="" />
        </span>
        <span class="mrow__roster-name" :class="{ 'mrow__roster-name--me': player.isMe }" :title="player.name">{{ player.name }}</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.mrow__roster {
  flex: none;
  width: 320px;
  height: 88px;
  display: flex;
  gap: 8px;
  padding: 4px 0;
}

.mrow__roster-col {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.mrow__roster-row {
  display: flex;
  align-items: center;
  gap: 4px;
  height: 16px;
  min-width: 0;
}

.mrow__roster-av {
  flex: none;
  width: 16px;
  height: 16px;
  border-radius: 5px;
  overflow: hidden;
  background: #2e3b57;
}

.mrow__roster-av img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.mrow__roster-name {
/* 记录主人那一行高亮（设计稿要求能一眼认出自己的名字） */
}
.mrow__roster-name--me {
color: var(--text-primary) !important;
font-weight: 600;
}
.mrow__roster-name {
  font-family: var(--font-body);
  font-size: var(--fs-xs);
  color: var(--text-secondary);
  /* 设计稿：Nm 用 textGrowth:auto 永不换行，超出按可用宽度截断 + 省略号 */
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
}

.mrow__roster-div {
  flex: none;
  width: 1px;
  background: var(--border);
}
</style>

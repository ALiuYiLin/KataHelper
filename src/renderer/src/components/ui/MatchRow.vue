<script setup lang="ts">
import { computed } from 'vue'
import AppIcon from '@renderer/components/AppIcon.vue'
import Avatar from './Avatar.vue'
import { MAX_BADGES, resolveBadge } from './badge'
import type { MatchRowData } from './types'

const props = withDefaults(defineProps<{ match: MatchRowData; expanded?: boolean }>(), {
  expanded: false
})
defineEmits<{ click: [] }>()

const ITEM_SLOTS = 6

const slots = computed(() => {
  const list = (props.match.items ?? []).slice(0, ITEM_SLOTS)
  while (list.length < ITEM_SLOTS) list.push(undefined)
  return list
})

/** 战绩标签：最多 4 个（设计稿 Badge1–4），样式按标签名（剥掉 xN 后缀）查表 */
const badges = computed(() =>
  (props.match.badges ?? [])
    .slice(0, MAX_BADGES)
    .map((label) => ({ label, style: resolveBadge(label) }))
)
</script>

<template>
  <div
    class="mrow"
    :class="[match.win ? 'mrow--win' : 'mrow--loss', expanded ? 'mrow--expanded' : '']"
    role="button"
    tabindex="0"
    @click="$emit('click')">
    <span class="mrow__bar" />
    <div class="mrow__avatar">
      <Avatar
        :size="44"
        :radius="12"
        :src="match.championIcon"
        :initial="match.championName.slice(0, 1)"
        :alt="match.championName" />
      <span v-if="match.party?.size" class="mrow__duo">
        <AppIcon name="users" :size="8" />
        <span>{{ match.party.size }}</span>
      </span>
    </div>
    <div class="mrow__champ">
      <div class="mrow__name-row">
        <span class="mrow__champ-name">{{ match.championName }}</span>
        <span class="mrow__position">{{ match.position }}</span>
      </div>
      <div v-if="badges.length" class="mrow__tags">
        <span
          v-for="item in badges"
          :key="item.label"
          class="mrow__badge"
          :style="{ background: item.style.background, color: item.style.color }">
          <AppIcon
            :name="item.style.icon"
            :size="9"
            :style="{ color: item.style.iconColor ?? item.style.color }" />
          <span>{{ item.label }}</span>
        </span>
      </div>
    </div>
    <div class="mrow__col mrow__col--queue">
      <span class="mrow__secondary">{{ match.queue }}</span>
      <span class="mrow__result">{{ match.win ? '胜利' : '失败' }}</span>
    </div>
    <div class="mrow__col mrow__col--kda">
      <span class="mrow__strong tnum">{{ match.kda }}</span>
      <span class="mrow__muted tnum">{{ match.kdaRatio }}</span>
    </div>
    <div class="mrow__col mrow__col--cs">
      <span class="mrow__strong tnum">{{ match.cs }}</span>
      <span class="mrow__muted tnum">{{ match.csPerMin }}</span>
    </div>
    <div class="mrow__items">
      <span v-for="(item, index) in slots" :key="index" class="mrow__item">
        <img v-if="item" :src="item" alt="" />
      </span>
    </div>
    <div class="mrow__col mrow__col--meta">
      <span class="mrow__secondary tnum">{{ match.duration }}</span>
      <span class="mrow__muted">{{ match.timeAgo }}</span>
    </div>
    <AppIcon :name="expanded ? 'chevron-down' : 'chevron-right'" :size="16" class="mrow__chevron" />
  </div>
</template>

<style scoped>
.mrow {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 10px 14px;
  border-radius: 12px;
  border: 1px solid var(--border);
  cursor: pointer;
  transition: filter 0.15s ease;
  min-width: 0;
}
.mrow:hover {
  filter: brightness(1.12);
}
.mrow--win {
  background: var(--win-soft);
}
.mrow--loss {
  background: var(--loss-soft);
}
/* 展开态（设计稿「对局展开态」）：背景更实、描边用胜负色、箭头朝下 */
.mrow--expanded.mrow--win {
  background: #35c08a1f;
  border-color: var(--win);
}
.mrow--expanded.mrow--loss {
  background: #e055681f;
  border-color: var(--loss);
}
.mrow--expanded .mrow__chevron {
  color: var(--win);
}
.mrow--expanded.mrow--loss .mrow__chevron {
  color: var(--loss);
}
.mrow__bar {
  flex: none;
  width: 3px;
  height: 52px;
  border-radius: 2px;
}
.mrow--win .mrow__bar {
  background: var(--win);
}
.mrow--loss .mrow__bar {
  background: var(--loss);
}
.mrow__avatar {
  position: relative;
  flex: none;
}
/* 开黑角标（设计稿 DuoBadge：头像左下角 22x13，主色实底 + 人数） */
.mrow__duo {
  position: absolute;
  left: 0;
  bottom: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 1px;
  width: 22px;
  height: 13px;
  border-radius: 4px;
  background: var(--blade);
  color: #fff;
  font-family: var(--font-body);
  font-size: 8.5px;
  font-weight: 700;
}
.mrow__champ {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
  /* 长昵称在列边界裁掉，不要挤坏后面的列（设计稿 P0 修复） */
  overflow: hidden;
}
.mrow__name-row {
  display: flex;
  align-items: flex-end;
  gap: 6px;
  min-width: 0;
}
.mrow__position {
  font-family: var(--font-cn);
  font-size: 11px;
  color: var(--text-muted);
  white-space: nowrap;
}
.mrow__tags {
  display: flex;
  align-items: center;
  gap: 3px;
  min-width: 0;
}
.mrow__badge {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 2px 4px;
  border-radius: 5px;
  font-family: var(--font-cn);
  font-size: 9px;
  font-weight: 600;
  line-height: 1;
  white-space: nowrap;
}
.mrow__champ-name {
  font-family: var(--font-cn);
  font-size: 14px;
  font-weight: 600;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mrow__col {
  display: flex;
  flex-direction: column;
  gap: 3px;
  flex: none;
}
.mrow__col--queue {
  width: 80px;
}
.mrow__col--kda {
  width: 104px;
}
.mrow__col--cs {
  width: 70px;
}
.mrow__col--meta {
  width: 72px;
  align-items: flex-end;
}
.mrow__strong {
  font-family: var(--font-body);
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary);
}
.mrow__secondary {
  font-family: var(--font-cn);
  font-size: 12px;
  color: var(--text-secondary);
}
.mrow__muted {
  font-family: var(--font-cn);
  font-size: 11px;
  color: var(--text-muted);
}
.mrow__result {
  font-family: var(--font-cn);
  font-size: 12px;
  font-weight: 600;
}
.mrow--win .mrow__result {
  color: var(--win);
}
.mrow--loss .mrow__result {
  color: var(--loss);
}
.mrow__items {
  display: flex;
  gap: 3px;
  flex: none;
}
.mrow__item {
  width: 20px;
  height: 20px;
  border-radius: 5px;
  background: var(--slot);
  overflow: hidden;
}
.mrow__item img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.mrow__chevron {
  color: var(--text-muted);
  flex: none;
}
</style>

<script setup lang="ts">
import { computed } from 'vue'

/** 设计稿里的头像：默认色块 + 首字，有图时显示图（英雄/召唤师头像都用它） */
const props = withDefaults(
  defineProps<{
    size?: number
    radius?: number
    initial?: string
    color?: string
    src?: string
    alt?: string
  }>(),
  { size: 40, initial: '?', color: '#2E3B57' }
)

const style = computed(() => {
  const r = props.radius ?? Math.round(props.size * 0.27)
  return {
    width: `${props.size}px`,
    height: `${props.size}px`,
    borderRadius: `${r}px`,
    background: props.src ? 'transparent' : props.color,
    fontSize: `${Math.round(props.size * 0.39)}px`
  }
})
</script>

<template>
  <div class="avatar" :style="style">
    <img v-if="src" class="avatar__img" :src="src" :alt="alt ?? initial" />
    <span v-else class="avatar__initial">{{ initial }}</span>
  </div>
</template>

<style scoped>
.avatar {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}
.avatar__img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.avatar__initial {
  color: #fff;
  font-family: var(--font-cn);
  font-weight: 700;
  line-height: 1;
}
</style>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'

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

/**
 * 图片加载失败（DDragon 版本不对 / 404 / 网络被拦）时退回「色块 + 首字」。
 * 以前这里只有 `v-if="src"`：URL 有值但 404 时是一块**透明空格**，
 * 看起来就是「图片没显示」——战绩行头像正好踩过这个坑。
 */
const failed = ref(false)
watch(
  () => props.src,
  () => {
    failed.value = false
  }
)

const showImage = computed(() => Boolean(props.src) && !failed.value)

const style = computed(() => {
  const r = props.radius ?? Math.round(props.size * 0.27)
  return {
    width: `${props.size}px`,
    height: `${props.size}px`,
    borderRadius: `${r}px`,
    background: showImage.value ? 'transparent' : props.color,
    fontSize: `${Math.round(props.size * 0.39)}px`
  }
})
</script>

<template>
  <div class="avatar" :style="style">
    <img
      v-if="showImage"
      class="avatar__img"
      :src="src"
      :alt="alt ?? initial"
      @error="failed = true" />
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

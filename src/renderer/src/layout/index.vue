<script setup lang="ts">
import { onMounted } from 'vue'
import { useTheme } from '@renderer/store/theme'
import { startAutoConnect } from '@renderer/utils/connection'
import { useChampSelectOverlay } from '@renderer/utils/champSelectOverlay'
import Sidebar from './Sidebar.vue'
import TopBar from './TopBar.vue'

// 启动即自动连接 LCU（不再有手动连接页），失败会自己重试
onMounted(() => {
  void startAutoConnect()
})

/** 选人阶段按设置自动开关悬浮小窗（设计稿 ScWKM） */
useChampSelectOverlay()

/** 壁纸 / 压暗层 / 红光只有赤刃有；深色与浅色是纯色底（设计稿如此） */
const { hasWallpaper } = useTheme()
</script>

<template>
  <div class="shell">
    <template v-if="hasWallpaper">
      <div class="shell__wallpaper" />
      <div class="shell__scrim" />
      <div class="shell__glow" />
    </template>

    <Sidebar />

    <div class="shell__main">
      <TopBar />
      <main class="shell__content">
        <RouterView />
      </main>
    </div>
  </div>
</template>

<style scoped>
.shell {
  position: relative;
  display: flex;
  width: 100%;
  height: 100vh;
  overflow: hidden;
  background: var(--bg-app);
}
.shell__wallpaper,
.shell__scrim,
.shell__glow {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.shell__wallpaper {
  background-image: url('../assets/images/kata.webp');
  background-size: cover;
  background-position: center;
  background-repeat: no-repeat;
}
.shell__scrim {
  background: var(--wallpaper-scrim);
}
.shell__glow {
  background: var(--blade-glow);
}
.shell__main {
  position: relative;
  z-index: 1;
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.shell__content {
  flex: 1;
  min-height: 0;
  padding: var(--density-page-pad, 24px);
  display: flex;
  overflow: auto;
}
</style>

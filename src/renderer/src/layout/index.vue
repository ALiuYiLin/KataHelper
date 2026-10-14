<script setup lang="ts">
import { onMounted } from 'vue'
import { startAutoConnect } from '@renderer/utils/connection'
import Sidebar from './Sidebar.vue'
import TopBar from './TopBar.vue'

// 启动即自动连接 LCU（不再有手动连接页），失败会自己重试
onMounted(() => {
  void startAutoConnect()
})
</script>

<template>
  <div class="shell">
    <div class="shell__wallpaper" />
    <div class="shell__scrim" />
    <div class="shell__glow" />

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
  background: linear-gradient(180deg, #0a0d132e 0%, #0a0d138f 26%, #0a0d13d6 52%, #0a0d13f0 100%);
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
  padding: 24px;
  display: flex;
  overflow: auto;
}
</style>

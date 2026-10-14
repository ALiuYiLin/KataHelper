<template>
  <div id="connect">
    <h1>请先启动英雄联盟客户端然后再运行卡特助手</h1>
    <button @click="connect">手动连接</button>
    <h1>appPort: {{ configStore.appPort }}</h1>
    <h1>remotingAuthToken: {{ configStore.remotingAuthToken }}</h1>
    <p v-if="message" class="error">{{ message }}</p>
    <button v-if="adminRequired" @click="restartAsAdmin">以管理员身份重启</button>
    <p v-if="adminRequired && !elevated" class="tip">
      当前不是管理员权限。若按钮无效（开发模式下无法自动提权），请用「以管理员身份运行」打开终端后重新执行
      pnpm dev。
    </p>
    <Loading v-if="showLoading"></Loading>
  </div>
</template>
<script lang="ts" setup>
import { getChampionInfo, getGameVersion, getPRunes, getSummonerSpell } from '@renderer/api/ddragon'
import { useChampionStore } from '@renderer/store'
import { useConfigStore } from '@renderer/store/config'
import { useGameStore } from '@renderer/store/game'
import Loading from './components/loading.vue'
import { ref } from 'vue'
import { routerPush } from '@renderer/router'
const configStore = useConfigStore()
const gameStore = useGameStore()
const championStore = useChampionStore()
const showLoading = ref(false)
const message = ref('')
const adminRequired = ref(false)
const elevated = ref(false)

async function restartAsAdmin(): Promise<void> {
  const ok = await window.api.relaunchAsAdmin()
  if (!ok) {
    message.value = '自动提权失败，请手动以管理员身份运行终端后重新执行 pnpm dev。'
  }
}

async function connect(): Promise<void> {
  showLoading.value = true
  message.value = ''
  adminRequired.value = false
  try {
    const result = await window.api.gameInfo()
    console.log('gameInfo: ', result)
    elevated.value = result.elevated
    if (!result.ok || !result.credentials) {
      adminRequired.value = result.needsAdmin
      message.value = result.error ?? '连接客户端失败'
      console.warn('LCU 诊断信息: ', result.details)
      showLoading.value = false
      return
    }
    configStore.appPort.value = result.credentials.appPort
    configStore.remotingAuthToken.value = result.credentials.remotingAuthToken
    const gameVersion = await getGameVersion<any>()
    gameStore.version = gameVersion[0]
    gameStore.summoner = await getSummonerSpell()
    gameStore.pRunes = await getPRunes()
    console.log('gameStore.pRunes: ', gameStore.pRunes)
    console.log('gameStore.summoner: ', gameStore.summoner)
    console.log('gameStore.version: ', gameStore.version)

    const champions = await getChampionInfo<any>()
    console.log('champions: ', champions)
    championStore.champions = champions['data']
    showLoading.value = false
    routerPush({ path: '/record' })
  } catch (error) {
    message.value = `连接失败: ${(error as Error).message}`
    showLoading.value = false
  }
}
</script>

<style scoped>
#connect {
  padding-top: 100px;
  display: flex;
  flex-direction: column;
  align-items: center;
}
.error {
  max-width: 720px;
  color: #d03050;
  text-align: center;
}
.tip {
  max-width: 720px;
  color: #909399;
  text-align: center;
}
</style>

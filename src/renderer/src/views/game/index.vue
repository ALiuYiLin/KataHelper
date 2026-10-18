<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import AppIcon from '@renderer/components/AppIcon.vue'
import type { Game } from '@renderer/types/match'
import { useConfigStore } from '@renderer/store/config'
import { useSummonerStore } from '@renderer/store/summoner'
import TeamColumn from './TeamColumn.vue'
import GameTopline from './GameTopline.vue'
import MatchStatusBar from './MatchStatusBar.vue'
import { devSessionFromGame } from './devSession'
import { PHASE_STEPS } from './mock'
import { useChampSelect } from './useChampSelect'

/** 悬浮小窗（设计稿 cffUE / Nnhun）：窗口由主进程建，这里只管开关 */
async function openOverlay(): Promise<void> {
  await window.api.overlayToggle()
}

/**
 * 选人会话 / 双方玩家 / 我的选择 / 推荐符文 / 常用出装 / 自动接受
 * 全部来自真实 LCU 数据，见 ./useChampSelect.ts。
 */
const {
  status,
  phaseChip,
  timerText,
  activeStep,
  queueLabel,
  queueSub,
  blueTeam,
  redTeam,
  banTotal,
  autoAccept,
  autoAcceptMessage,
  autoAcceptFailed,
  useSessionPreview
} = useChampSelect()

/*
 * DEV 预览通道（`KATA_DEV_PREVIEW=1` 时生效）：
 * 战绩页每行会出现「用这局看对局助手」，跳过来时带 `?preview=<gameId>`；
 * 这里把那一局的 10 个人当成「正在选人」注入，页面其余逻辑全部照真实路径跑。
 * 生产环境（没开这个环境变量）整段是空操作。
 */
const route = useRoute()
const configStore = useConfigStore()
const summonerStore = useSummonerStore()
const devPreviewId = ref(0)
const devPreviewError = ref('')

onMounted(async () => {
  const flags = await window.api.devFlags().catch(() => ({ preview: false }))
  if (!flags?.preview) return
  const gameId = Number(route.query.preview ?? 0)
  if (!gameId) return
  devPreviewId.value = gameId
  try {
    const response = await window.api.requestRaw({
      baseURL: `https://127.0.0.1:${configStore.appPort.value}`,
      auth: { username: 'riot', password: configStore.remotingAuthToken.value as string },
      url: `/lol-match-history/v1/games/${gameId}`,
      method: 'get'
    })
    const game = response.data as Game | null
    if (!game) {
      devPreviewError.value = `拿不到对局 ${gameId}（HTTP ${response.status}）`
      return
    }
    // SGP 要用平台（国服 HN1 等）才能选主机；对局记录里带 platformId，先写进 store
    if (game.platformId) configStore.platformId.value = String(game.platformId)
    // 「自己」是谁要靠 summoner 资料判断；没加载就先拉一次，否则会把别人当自己
    if (!summonerStore.profile?.puuid) await summonerStore.load(true)
    const myPuuid = String(summonerStore.profile?.puuid ?? '')
    await useSessionPreview(devSessionFromGame(game, myPuuid))
  } catch (error) {
    devPreviewError.value = (error as Error).message
  }
})

/** 自动接受开关：只存本地状态（不落盘），打开后轮询 ready-check 并自动同意 */
const AUTO_ACCEPT_HINT = '开启后会自动接受对局'

const emptyIcon = computed(() => {
  if (status.value === 'offline') return 'server'
  return 'swords'
})

const emptyTitle = computed(() => {
  if (status.value === 'loading') return '正在读取选人会话…'
  if (status.value === 'offline') return '未连接客户端'
  return '当前不在选人阶段'
})

const emptySub = computed(() => {
  if (status.value === 'loading') return '正在读取 LCU 选人会话（/lol-champ-select/v1/session）'
  if (status.value === 'offline') return '请先启动英雄联盟客户端，并在「连接」页完成连接'
  return '进入禁用/选用英雄阶段后，这里会显示双方阵容、我的选择、推荐符文与常用出装'
})
</script>

<template>
  <div class="page">
    <!-- 顶栏：布局层已经提供 TopBar，设计稿 TopBar 里的阶段胶囊与自动接受开关放在页面内容顶部 -->
    <GameTopline
      :phase-chip="phaseChip"
      :auto-accept-hint="AUTO_ACCEPT_HINT"
      :auto-accept="autoAccept"
      :auto-accept-message="autoAcceptMessage"
      :auto-accept-failed="autoAcceptFailed"
      @open-overlay="openOverlay"
      @toggle-auto-accept="autoAccept = !autoAccept" />

    <!-- 不在选人阶段（LCU 返回 404）：只显示空状态，不显示任何假的对局 -->
    <section v-if="status !== 'active'" class="empty">
      <span class="empty__icon">
        <AppIcon :name="emptyIcon" :size="28" />
      </span>
      <span class="empty__title">{{ emptyTitle }}</span>
      <span class="empty__sub">{{ emptySub }}</span>
    </section>

    <template v-else>
      <!-- MatchStatus -->
      <MatchStatusBar
        :queue-label="queueLabel"
        :queue-sub="queueSub"
        :steps="PHASE_STEPS"
        :active-step="activeStep"
        :timer-text="timerText" />

      <!-- TeamsRow：蓝色方 ｜ 红色方（设计稿 FdsFG 就两列；符文/出装在小窗里） -->
      <section class="teams">
        <TeamColumn :team="blueTeam" :ban-total="banTotal" />
        <TeamColumn :team="redTeam" :ban-total="banTotal" />
      </section>
    </template>
  </div>
</template>

<style scoped src="./game.css"></style>

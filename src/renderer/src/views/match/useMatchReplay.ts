/**
 * 「查看重播」的完整交互（只读预检 → 明确失败原因 → 最后才 POST watch）。
 *
 * 从 `useMatchDetail.ts` 抽出来的第六层（原来约 80 行）。
 *
 * 顺序（不变）：读 `/lol-replays/v1/configuration` 检查三个开关 →
 * 读 `/lol-replays/v1/metadata/{gameId}` 检查 state（lost / incompatible）→
 * 最后 `POST /lol-replays/v1/rofls/{gameId}/watch`。
 */
import { ref, type Ref } from 'vue'
import { lcuGet, requestRaw } from '@renderer/utils'
import type { ReplayConfiguration, ReplayMetadata } from './types'

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
export function useMatchReplay(gameId: Ref<number>) {
  const replayBusy = ref(false)
  const replayMessage = ref('')
  const replayTone = ref<'muted' | 'win' | 'loss'>('muted')

  function replayFail(message: string): void {
    replayMessage.value = message
    replayTone.value = 'loss'
  }

  function replayOk(message: string): void {
    replayMessage.value = message
    replayTone.value = 'win'
  }

  /**
   * 「查看重播」：先**只读**确认这一局到底能不能播（客户端开关 + 回放元数据），
   * 拿不到就明确说原因，不假装能播。
   *
   * 确认通过后调 `POST /lol-replays/v1/rofls/{gameId}/watch`（用户主动点击触发的唯一一次非 GET）。
   * 这个 body 的 DTO（`LolReplaysReplayContextData`）没有字段定义，实测只确认了路径存在，
   * 所以失败时把 LCU 的状态码/原因原样显示出来。
   */
  async function playReplay(): Promise<void> {
    const id = gameId.value
    if (!id || replayBusy.value) return
    replayBusy.value = true
    replayMessage.value = ''
    try {
      const config = await lcuGet<ReplayConfiguration>('/lol-replays/v1/configuration')
      if (!config.ok || !config.data) {
        replayFail(`读取回放配置失败（HTTP ${config.status}）`)
        return
      }
      if (!config.data.isReplaysEnabled) {
        replayFail('客户端没有启用回放功能')
        return
      }
      if (!config.data.isReplaysForMatchHistoryEnabled) {
        replayFail('客户端「对局记录回放」是关闭的')
        return
      }
      if (config.data.isPlayingReplay) {
        replayFail('客户端正在播放另一个回放')
        return
      }
      const metadata = await lcuGet<ReplayMetadata>(`/lol-replays/v1/metadata/${id}`)
      if (!metadata.ok || !metadata.data) {
        replayFail(`这一局没有回放记录（HTTP ${metadata.status}）`)
        return
      }
      const state = metadata.data.state ?? ''
      if (state === 'lost') {
        replayFail('这一局的回放已经过期，客户端不再保留')
        return
      }
      if (state === 'incompatible') {
        replayFail('这一局的回放与当前客户端版本不兼容')
        return
      }
      const result = await requestRaw({
        url: `/lol-replays/v1/rofls/${id}/watch`,
        method: 'post',
        data: {}
      })
      if (result.status >= 200 && result.status < 300) {
        replayOk(
          state === 'download' ? '已交给客户端下载并播放这一局回放' : '已交给客户端播放这一局回放'
        )
        return
      }
      replayFail(`启动回放失败：HTTP ${result.status}${result.error ? ` · ${result.error}` : ''}`)
    } catch (err) {
      replayFail(err instanceof Error ? err.message : String(err))
    } finally {
      replayBusy.value = false
    }
  }

  return { replayBusy, replayMessage, replayTone, playReplay }
}

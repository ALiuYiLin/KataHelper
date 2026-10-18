import './styles/tokens.css'
import './styles/base.css'
import './styles/scroll.css'

import { createApp } from 'vue'
import { createPinia } from 'pinia'
import 'virtual:svg-icons-register'

import App from './App.vue'
import OverlayPanel from './views/overlay/index.vue'
import router from './router'
import { initTheme } from './store/theme'
import { initAppSettings } from './store/settings'
import { installDebugApi } from './debug'
import { installBrowserApiShim } from './debug/browserBridge'
import { registerAllProbes } from './debug/probes'

/**
 * 悬浮小窗（设计稿 `cffUE` / `Nnhun`）和主窗口**共用这一个入口**，
 * 靠 URL 上的 `?overlay=1` 区分（主进程 `createOverlayWindow` 就是这么加载的）。
 *
 * 为什么不用路由：小窗是另一个 BrowserWindow，生产环境走 `loadFile`，
 * `createWebHistory` 的深链接在 `file://` 下不可靠；一个 query 参数最省事。
 */
const isOverlay = new URLSearchParams(window.location.search).get('overlay') === '1'

// 挂载前先应用主题（写 <html data-theme>），避免首帧用错主题闪一下
initTheme()

// 开发期：普通浏览器里没有 preload，用 HTTP 桥顶上（Electron 里是 no-op）
if (import.meta.env.DEV) installBrowserApiShim()

const app = createApp(isOverlay ? OverlayPanel : App)
app.use(createPinia())
if (!isOverlay) app.use(router)

app.mount('#app')

/**
 * 调试面（仅 dev）：挂 `window.__KATA_DEBUG__` 并注册各界面探针，
 * 供 `scripts/dev/probe.mjs` / `scripts/design-parity.mjs` 读取真实渲染结果。
 * 生产构建里 `import.meta.env.DEV` 为 false，整段被摇掉。
 */
if (import.meta.env.DEV) {
  installDebugApi()
  if (window.__KATA_DEBUG__) registerAllProbes(window.__KATA_DEBUG__)
}

// 系统集成设置（密度等）要等挂载后读一次主进程；失败就用默认值
void initAppSettings()

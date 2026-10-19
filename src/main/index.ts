import {
  app,
  shell,
  BrowserWindow,
  screen,
  Tray,
  Menu,
  nativeImage,
  session,
  dialog,
  clipboard
} from 'electron'
import { join } from 'path'
import https from 'https'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import { registerAppIpc } from './ipc/app'
import { registerOverlayIpc } from './ipc/overlay'
import { registerDebugIpc } from './ipc/debug'
import { captureIpcHandlers, startDevBridge } from './devBridge'
import { discoverLcuCredentials, createLcuClient, registerLcu } from '@10coding/kata-lcu/main'
import { registerSystemIpc } from './ipc/system'
import { installApiRecorder } from './utils/apiRecorder'
import { getChampionStrategy } from './stats/tencent101'
import type { AxiosRequestConfig } from 'axios'
import icon from '../../resources/icon.png?asset'
import { registerEmblemProtocol, registerEmblemScheme, clearEmblemCache } from './utils/emblems'
import {
  applyLaunchAtLogin,
  getAppSettings,
  loadAppSettings,
  readLaunchAtLogin,
  type AppSettings
} from './utils/appSettings'
import { createMainContext } from '@10coding/kata-core/main'
import { registerAppInfo } from '@10coding/kata-app-info/main'
import { registerGameSetting } from '@10coding/kata-game-setting/main'
import { registerAutomation } from '@10coding/kata-automation/main'

/*
 * LCU 用的是**自签名证书**（`https://127.0.0.1:{port}`），所以要放开校验。
 * 但**只对 LCU 生效**：以前这里是 `process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'`，
 * 那等于把整个进程（包括所有外网请求）的 TLS 校验都关了，还会在控制台打警告。
 * 现在改成给 LCU 请求单独挂 `rejectUnauthorized: false` 的 agent。
 */
const lcuHttpsAgent = new https.Agent({ rejectUnauthorized: false })

/** 这个 URL 是不是指向本机 LCU */
function isLoopbackUrl(url?: string): boolean {
  if (!url) return false
  return /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:|\/)/i.test(url)
}

/** 给 LCU 请求补上「不校验自签证书」的 agent，外网请求一律不动 */
function withLcuAgent(config: AxiosRequestConfig): AxiosRequestConfig {
  if (!isLoopbackUrl(config.url) && !isLoopbackUrl(config.baseURL)) return config
  return { ...config, httpsAgent: lcuHttpsAgent }
}

// 段位徽章的自定义协议（kata-emblem://）必须在 app ready 之前登记权限
registerEmblemScheme()

/**
 * 悬浮小窗（设计稿 `cffUE` / `Nnhun` / `ScWKM`）：440 宽、无边框、默认置顶、不占任务栏。
 *
 * 和主窗口**共用一个渲染层入口**，靠 `?overlay=1` 区分（见 `src/renderer/src/main.ts`）：
 * 这样不用为它单开一套 vite 产物，生产环境 `loadFile` 也能用（hash 路由在 file:// 下不可靠）。
 */
const OVERLAY_WIDTH = 489
const OVERLAY_HEIGHT = 667
let overlayWindow: BrowserWindow | null = null

function loadRenderer(target: BrowserWindow, query?: Record<string, string>): void {
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    const url = new URL(process.env['ELECTRON_RENDERER_URL'])
    for (const [key, value] of Object.entries(query ?? {})) url.searchParams.set(key, value)
    target.loadURL(url.toString())
  } else {
    target.loadFile(join(__dirname, '../renderer/index.html'), query ? { query } : undefined)
  }
}

function createOverlayWindow(): BrowserWindow {
  if (overlayWindow && !overlayWindow.isDestroyed()) {
    overlayWindow.show()
    overlayWindow.focus()
    return overlayWindow
  }

  overlayWindow = new BrowserWindow({
    width: OVERLAY_WIDTH,
    height: OVERLAY_HEIGHT,
    minWidth: OVERLAY_WIDTH,
    maxWidth: OVERLAY_WIDTH,
    minHeight: 420,
    resizable: false,
    frame: false,
    show: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    backgroundColor: '#0A0D13',
    autoHideMenuBar: true,
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  // 'screen-saver' 这一层能盖住无边框全屏的游戏客户端（默认层会被压在下面）
  overlayWindow.setAlwaysOnTop(true, 'screen-saver')
  overlayWindow.on('ready-to-show', () => overlayWindow?.show())
  overlayWindow.on('closed', () => {
    overlayWindow = null
  })

  // 默认贴右下角，离屏幕边 24px
  const { workArea } = screen.getPrimaryDisplay()
  overlayWindow.setPosition(
    Math.round(workArea.x + workArea.width - OVERLAY_WIDTH - 24),
    Math.round(workArea.y + workArea.height - OVERLAY_HEIGHT - 24)
  )

  loadRenderer(overlayWindow, { overlay: '1' })
  return overlayWindow
}

/* ------------------------------------------------ 系统集成：托盘 / 材质 / 自启 */
/*
 * 这几个都跟「设计稿设置页的开关」一一对应，且必须由主进程做：
 * 托盘是进程级资源、窗口材质是 BrowserWindow 的方法、登录项是 OS 的。
 */

let mainWindowRef: BrowserWindow | null = null
let tray: Tray | null = null
/** 真的在退出（区分「关窗口」和「退出程序」） */
let quitting = false

/** 亚克力材质：只有 Win11 22H2+ 才有，失败就当没这个能力 */
function applyWindowEffect(target: BrowserWindow, enabled: boolean): boolean {
  try {
    target.setBackgroundMaterial(enabled ? 'acrylic' : 'none')
    return true
  } catch {
    return false
  }
}

function ensureTray(): void {
  if (tray && !tray.isDestroyed()) {
    return
  }
  try {
    // 用应用图标当托盘图标；打包后 resources/icon.png 一定在
    const image = nativeImage.createFromPath(icon).resize({ width: 16, height: 16 })
    tray = new Tray(image)
    tray.setToolTip('卡特助手')
    tray.setContextMenu(
      Menu.buildFromTemplate([
        {
          label: '显示主界面',
          click: () => {
            mainWindowRef?.show()
            mainWindowRef?.focus()
          }
        },
        { label: '悬浮小窗', click: () => createOverlayWindow() },
        { type: 'separator' },
        {
          label: '退出',
          click: () => {
            quitting = true
            app.quit()
          }
        }
      ])
    )
    tray.on('click', () => {
      mainWindowRef?.show()
      mainWindowRef?.focus()
    })
  } catch {
    tray = null
  }
}

function destroyTray(): void {
  if (tray && !tray.isDestroyed()) tray.destroy()
  tray = null
}

/**
 * 把设置落地到系统：登录项 + 托盘。
 * 返回主进程这边的**真实**状态（不是渲染层以为的状态）。
 */
function applySystemSettings(settings: AppSettings): {
  settings: AppSettings
  trayActive: boolean
  launchAtLoginSupported: boolean
} {
  const packaged = app.isPackaged
  applyLaunchAtLogin(settings.launchAtLogin, packaged)
  if (settings.minimizeToTray) ensureTray()
  else destroyTray()
  if (mainWindowRef && !mainWindowRef.isDestroyed()) {
    applyWindowEffect(mainWindowRef, settings.windowEffect)
  }
  return {
    settings: { ...settings, launchAtLogin: readLaunchAtLogin(packaged) },
    trayActive: Boolean(tray && !tray.isDestroyed()),
    launchAtLoginSupported: packaged
  }
}

function createWindow(): void {
  /*
   * 窗口尺寸对齐设计稿：设计稿是 1440x900 的固定画布（侧栏 216 + 内容区 1224）。
   * - 打开时就是 1440x900，和设计稿 1:1
   * - **最小尺寸也取设计稿尺寸**：被拖小之后排版会挤坏（列被压缩、内容溢出），所以不允许更小；
   *   设计稿右上角自带最大化按钮，说明本来就要能放大，所以不锁死上限
   * - 万一工作区比设计稿还小（小屏笔记本），退到工作区大小，别让窗口跑到屏幕外
   */
  const { workAreaSize } = screen.getPrimaryDisplay()
  const width = Math.min(1600, workAreaSize.width)
  const height = Math.min(1000, workAreaSize.height)

  // Create the browser window.
  const mainWindow = new BrowserWindow({
    width,
    height,
    minWidth: width,
    minHeight: height,
    show: false,
    // 设计稿自带最小化/最大化/关闭按钮，所以用无边框窗口
    frame: false,
    backgroundColor: '#0A0D13',
    autoHideMenuBar: true,
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindowRef = mainWindow

  /*
   * 关闭行为由设置决定（设计稿设置页的两行开关）：
   * - 「关闭窗口时退出程序」开着 → 直接退出
   * - 否则「最小化到系统托盘」开着 → 隐藏到托盘，进程继续跑
   * `quitting` 用来区分「用户真的点了退出」和「只是关窗口」，避免退不掉。
   */
  mainWindow.on('close', (event) => {
    if (quitting) return
    const settings = getAppSettings()
    if (settings.quitOnClose) return
    if (!settings.minimizeToTray) return
    event.preventDefault()
    mainWindow.hide()
    ensureTray()
  })

  mainWindow.on('closed', () => {
    mainWindowRef = null
  })

  // 亚克力材质（Win11 22H2+）：失败不影响窗口本身
  applyWindowEffect(mainWindow, getAppSettings().windowEffect)

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // HMR for renderer base on electron-vite cli.
  // Load the remote URL for development or the local html file for production.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app.whenReady().then(() => {
  // Set app user model id for windows
  electronApp.setAppUserModelId('com.electron')

  // 段位徽章：kata-emblem://emblem/{tier}.png → 命中缓存直接给，没有就现拉一次
  // （必须在 createWindow 之前挂上，否则首屏战绩页的 <img> 会先撞上未注册的协议）
  registerEmblemProtocol()

  // Default open or close DevTools by F12 in development
  // and ignore CommandOrControl + R in production.
  // see https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  /* ---------------------------------------------------------------- IPC */
  /*
   * handler 按领域拆在 src/main/ipc/：
   * - system.ts        窗口控制 / LCU 直通 / SGP / 101 数据站
   * - game-settings.ts 游戏设置快照（13 个）
   * - overlay.ts       悬浮小窗（5 个）
   * - automation.ts    自动化规则 + DEV 开关
   * - app.ts           应用设置 / 版本 / 缓存
   */
  // 开发期：先接管 ipcMain.handle（记录白名单），再装录制/回放，最后才注册业务 IPC。
  // 顺序不能反：devBridge 记录的是「最终被调用的那个函数」，录制层要在它之上包一层，
  // 这样浏览器调试（`/__bridge/invoke`）走到的也是录制后的 handler。
  if (!app.isPackaged) {
    captureIpcHandlers()
    installApiRecorder()
    startDevBridge()
  }

  registerSystemIpc({ withLcuAgent })
  registerOverlayIpc({
    getWindow: () => overlayWindow,
    createWindow: createOverlayWindow
  })
  registerAppIpc({ getTray: () => tray, applySystemSettings })

  /* ------------------------------------------------------ 包化试点 packages/* */
  /*
   * 每个包只做两件事：导出 `register(ctx, deps)`，由这里统一挂上；
   * IPC 通道固定只有 `kata:invoke` / `kata:manifest` 两条（见 packages/core）。
   * 平台能力（版本号 / userData / LCU 客户端 / 文件对话框 / 剪贴板）从 app 注入，
   * 包里不 import electron。
   */
  const packages = createMainContext()
  registerLcu(packages, {
    userDataPath: () => app.getPath('userData'),
    pickInstallDir: async () => {
      const result = await dialog.showOpenDialog({
        title: '选择英雄联盟安装目录',
        properties: ['openDirectory']
      })
      return result.canceled || !result.filePaths.length ? null : result.filePaths[0]
    }
  })
  registerAppInfo(packages, {
    version: () => app.getVersion(),
    userDataPath: () => app.getPath('userData'),
    clearCache: async () => {
      try {
        await session.defaultSession.clearCache()
        await session.defaultSession.clearStorageData({ storages: ['cachestorage', 'shadercache'] })
        await clearEmblemCache()
        return true
      } catch {
        return false
      }
    }
  })
  registerGameSetting(packages, {
    userDataPath: () => app.getPath('userData'),
    lcu: async () => {
      const result = await discoverLcuCredentials()
      if (!result.ok || !result.credentials) {
        throw new Error(result.error ?? '找不到客户端凭证，请先启动英雄联盟客户端')
      }
      const { http } = createLcuClient({
        appPort: result.credentials.appPort,
        remotingAuthToken: result.credentials.remotingAuthToken
      })
      // 游戏设置这条链路把 404 当"当前没有这个上下文"，不能让 axios 抛
      http.defaults.validateStatus = () => true
      return { client: http }
    },
    pickFile: async () => {
      const result = await dialog.showOpenDialog({
        title: '选择快照文件',
        properties: ['openFile'],
        filters: [{ name: '游戏设置快照', extensions: ['kata-snapshot', 'json'] }]
      })
      return result.canceled ? null : (result.filePaths[0] ?? null)
    },
    saveFile: async ({ defaultPath }) => {
      const result = await dialog.showSaveDialog({
        title: '导出游戏设置快照',
        defaultPath,
        filters: [{ name: '游戏设置快照', extensions: ['kata-snapshot', 'json'] }]
      })
      return result.canceled || !result.filePath ? null : result.filePath
    },
    copyText: (text: string) => {
      clipboard.writeText(text)
      return true
    }
  })
  registerAutomation(packages, {
    userDataPath: () => app.getPath('userData'),
    credentials: async () => {
      const result = await discoverLcuCredentials()
      if (!result.ok || !result.credentials) return null
      return {
        appPort: result.credentials.appPort,
        remotingAuthToken: result.credentials.remotingAuthToken
      }
    },
    championStrategy: ({ championId, lane }) =>
      getChampionStrategy({ championId, lane, itier: 0 })
  })
  packages.attach()

  // 调试面（仅 dev）：LCU 事件镜像 / 日志级别 / 运行时转储
  if (!app.isPackaged) {
    registerDebugIpc({
      getOverlayWindow: () => overlayWindow,
      ensureOverlayWindow: () => createOverlayWindow(),
      getLcuState: async () => {
        const result = await discoverLcuCredentials()
        return {
          port: result.credentials ? Number(result.credentials.appPort) : undefined,
          source: result.credentials?.source,
          connected: Boolean(result.credentials)
        }
      }
    })
  }

  // 设置：先读盘再应用，然后建窗口（托盘/登录项要在窗口出现前就位）
  const bootSettings = loadAppSettings()
  applySystemSettings(bootSettings)

  createWindow()

  app.on('activate', function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('before-quit', () => {
  quitting = true
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

// In this file you can include the rest of your app's specific main process
// code. You can also put them in separate files and require them here.
// LCU 凭证的发现逻辑见 ./utils/lcu.ts

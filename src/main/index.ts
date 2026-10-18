import {
  app,
  shell,
  BrowserWindow,
  ipcMain,
  session,
  dialog,
  screen,
  Tray,
  Menu,
  nativeImage
} from 'electron'
import { join } from 'path'
import https from 'https'
import { readdir, stat, writeFile } from 'fs/promises'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import axios, { AxiosRequestConfig } from 'axios'
import { discoverLcuCredentials, isElevated, relaunchAsAdmin } from './utils/lcu'
import {
  applySnapshot,
  createSnapshot,
  exportSnapshot,
  gameSettingsStatus,
  importSnapshot,
  inspectSnapshotSource,
  listSnapshots,
  previewDiff,
  readSnapshot,
  removeSnapshot,
  snapshotSummary
} from './utils/gameSettings'
import {
  getChampionStats,
  getChampionStrategy,
  type StatsLane,
  type StatsSort
} from './stats/tencent101'
import { clearEmblemCache, registerEmblemProtocol, registerEmblemScheme } from './utils/emblems'
import { sgpRequest } from './utils/sgp'
import {
  clearLogs,
  exportAutomation,
  importAutomation,
  loadAutomation,
  readLogs,
  RULE_TITLES,
  saveAutomation,
  setRuleEnabled,
  type AutomationSettings,
  type RuleId
} from './utils/automation'
import {
  isAutomationEngineRunning,
  startAutomationEngine,
  stopAutomationEngine
} from './utils/automationEngine'
import {
  applyLaunchAtLogin,
  getAppSettings,
  loadAppSettings,
  readLaunchAtLogin,
  saveAppSettings,
  type AppSettings
} from './utils/appSettings'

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

  // IPC test
  ipcMain.on('ping', () => console.log('pong'))
  ipcMain.on('window:control', (event, action: 'minimize' | 'toggle-maximize' | 'close') => {
    const window = BrowserWindow.fromWebContents(event.sender)
    if (!window) return
    if (action === 'minimize') {
      window.minimize()
    } else if (action === 'toggle-maximize') {
      if (window.isMaximized()) {
        window.unmaximize()
      } else {
        window.maximize()
      }
    } else if (action === 'close') {
      window.close()
    }
  })
  ipcMain.handle('getGameInfo', () => discoverLcuCredentials())
  /* 游戏设置快照（设计稿 todo.md 第六节） */
  ipcMain.handle('gameSettings:status', () => gameSettingsStatus())
  ipcMain.handle('gameSettings:list', () => listSnapshots())
  ipcMain.handle('gameSettings:create', (_event, input: { label: string; scope?: unknown }) =>
    createSnapshot({
      label: input.label,
      kind: 'manual',
      scope: (input.scope ?? undefined) as never
    })
  )
  ipcMain.handle('gameSettings:read', (_event, id: string) => readSnapshot(id))
  ipcMain.handle('gameSettings:remove', (_event, id: string) => removeSnapshot(id))
  ipcMain.handle('gameSettings:preview', (_event, id: string) => previewDiff(id))
  ipcMain.handle('gameSettings:apply', (_event, id: string, options) =>
    applySnapshot(id, options ?? {})
  )
  ipcMain.handle('gameSettings:summary', (_event, id: string) => snapshotSummary(id))
  ipcMain.handle('gameSettings:export', (_event, id: string, mode: 'file' | 'code' | 'json') =>
    exportSnapshot(id, mode)
  )
  ipcMain.handle('gameSettings:inspect', (_event, source) => inspectSnapshotSource(source))
  ipcMain.handle('gameSettings:import', (_event, input) => importSnapshot(input))
  ipcMain.handle('gameSettings:pickFile', async () => {
    const { dialog } = await import('electron')
    const result = await dialog.showOpenDialog({
      title: '选择快照文件',
      properties: ['openFile'],
      filters: [{ name: '游戏设置快照', extensions: ['kata-snapshot', 'json'] }]
    })
    return result.canceled ? null : (result.filePaths[0] ?? null)
  })
  ipcMain.handle('gameSettings:copy', (_event, text: string) => {
    const { clipboard } = require('electron') as typeof import('electron')
    clipboard.writeText(text)
    return true
  })
  ipcMain.handle('isElevated', () => isElevated())
  ipcMain.handle('relaunchAsAdmin', () => relaunchAsAdmin())
  // ipcMain.handle('request', (_event, config: AxiosRequestConfig) => {
  //   return new Promise((resolve, reject) => {
  //     axios
  //       .request(config)
  //       .then((res) => {
  //         resolve(res.data)
  //       })
  //       .catch((error) => {
  //         reject(error)
  //       })
  //   })
  // })
  ipcMain.handle('request', (_event, config: AxiosRequestConfig) => {
    return new Promise((resolve, reject) => {
      axios
        .request(withLcuAgent(config))
        .then((res) => {
          resolve(res.data)
        })
        .catch((error) => {
          reject(error)
        })
    })
  })

  // 带状态码的请求：LCU 里 404 往往表示「当前没有这个上下文」（例如不在选人时
  // /lol-champ-select/v1/session），不能当成异常，所以这里把状态码透给渲染层
  ipcMain.handle('requestRaw', async (_event, config: AxiosRequestConfig) => {
    try {
      const response = await axios.request({
        ...withLcuAgent(config),
        validateStatus: () => true
      })
      return { status: response.status, data: response.data }
    } catch (error) {
      return { status: 0, data: null, error: (error as Error).message }
    }
  })

  // SGP（客户端→后端的私有 HTTP）：token / 主机表 / 重试都在 main 里，token 不下发渲染层
  ipcMain.handle('sgp:request', (_event, options) => sgpRequest(options))

  /* --------------------------------------------------------- 悬浮小窗 */
  ipcMain.handle('overlay:toggle', () => {
    const existing = overlayWindow && !overlayWindow.isDestroyed() ? overlayWindow : null
    if (existing && existing.isVisible()) {
      existing.hide()
      return { open: false, pinned: existing.isAlwaysOnTop() }
    }
    const window = createOverlayWindow()
    window.show()
    return { open: true, pinned: window.isAlwaysOnTop() }
  })

  ipcMain.handle('overlay:close', () => {
    overlayWindow?.close()
    return { open: false, pinned: false }
  })

  ipcMain.handle('overlay:minimize', () => {
    overlayWindow?.minimize()
    return { open: true, pinned: overlayWindow?.isAlwaysOnTop() ?? false }
  })

  /** 置顶开关：设计稿 TitleBar 上的 PinBtn */
  ipcMain.handle('overlay:setPin', (_event, pinned: boolean) => {
    if (!overlayWindow || overlayWindow.isDestroyed()) return { open: false, pinned: false }
    overlayWindow.setAlwaysOnTop(Boolean(pinned), 'screen-saver')
    return { open: overlayWindow.isVisible(), pinned: overlayWindow.isAlwaysOnTop() }
  })

  ipcMain.handle('overlay:state', () => {
    const open = Boolean(overlayWindow && !overlayWindow.isDestroyed() && overlayWindow.isVisible())
    return { open, pinned: overlayWindow?.isAlwaysOnTop() ?? false }
  })

  /* --------------------------------------------- 系统集成设置（设置页的开关） */
  /*
   * 这些开关必须由主进程落实：登录项是 OS 的、托盘是进程级资源、
   * 窗口材质是 BrowserWindow 的方法、关闭行为是窗口事件。
   * 返回值一律是**主进程这边的真实状态**，界面按它显示，不信本地缓存。
   */
  ipcMain.handle('app:settings:get', () => {
    const settings = getAppSettings()
    return {
      settings: {
        ...settings,
        launchAtLogin: readLaunchAtLogin(app.isPackaged)
      },
      trayActive: Boolean(tray && !tray.isDestroyed()),
      launchAtLoginSupported: app.isPackaged,
      windowEffectSupported: process.platform === 'win32'
    }
  })

  /* ------------------------------------------------------------- 自动化 */
  ipcMain.handle('automation:get', () => ({
    settings: loadAutomation(),
    logs: readLogs(20),
    running: isAutomationEngineRunning(),
    /** 哪些规则真的接入了（其余在界面上会标「未接入」，不假装能开） */
    implemented: ['autoAccept', 'autoBan', 'autoPick', 'autoRunes', 'autoHonor', 'autoChat'],
    titles: RULE_TITLES
  }))

  ipcMain.handle('automation:set', (_event, patch: Partial<AutomationSettings>) => {
    const saved = saveAutomation(patch ?? {})
    if (saved.master) startAutomationEngine()
    else stopAutomationEngine()
    return { settings: saved, running: isAutomationEngineRunning() }
  })

  ipcMain.handle('automation:toggleRule', (_event, rule: RuleId, enabled: boolean) => {
    const saved = setRuleEnabled(rule, enabled)
    return { settings: saved }
  })

  ipcMain.handle('automation:clearLogs', () => {
    clearLogs()
    return { logs: readLogs(20) }
  })

  ipcMain.handle('automation:logs', () => readLogs(20))

  /** 导出/导入规则配置（固定写到 userData/automation-export.json，不走原生对话框） */
  /**
   * DEV 调试开关（只读环境变量，不改任何行为）：KATA_DEV_PREVIEW=1 时
   * 战绩列表会出现「用这局数据看对局助手」，对局助手页会用一个真实对局造出选人会话。
   */
  ipcMain.handle('dev:flags', () => ({ preview: process.env.KATA_DEV_PREVIEW === '1' }))

  ipcMain.handle('automation:export', () => exportAutomation())
  ipcMain.handle('automation:import', () => {
    const result = importAutomation()
    if (result.settings.master) startAutomationEngine()
    else stopAutomationEngine()
    return result
  })

  ipcMain.handle('app:settings:set', (_event, patch: Partial<AppSettings>) => {
    const saved = saveAppSettings(patch ?? {})
    const applied = applySystemSettings(saved)
    return { ...applied, windowEffectSupported: process.platform === 'win32' }
  })

  // 设置页要用的真实信息：版本号 + 缓存占用 + 清缓存
  ipcMain.handle('app:version', () => app.getVersion())

  ipcMain.handle('app:cacheStats', async () => {
    const root = app.getPath('userData')
    const dirSize = async (dir: string): Promise<number> => {
      let total = 0
      try {
        for (const entry of await readdir(dir, { withFileTypes: true })) {
          const full = join(dir, entry.name)
          if (entry.isDirectory()) {
            total += await dirSize(full)
          } else {
            total += (await stat(full)).size
          }
        }
      } catch {
        // 目录不存在就跳过
      }
      return total
    }
    let bytes = 0
    for (const name of [
      'Cache',
      'Code Cache',
      'GPUCache',
      'DawnCache',
      'blob_storage',
      'emblems'
    ]) {
      bytes += await dirSize(join(root, name))
    }
    return { bytes, path: root }
  })

  ipcMain.handle('app:clearCache', async () => {
    try {
      await session.defaultSession.clearCache()
      // 只清缓存类存储，不动 localStorage（以后 App 设置可能存那里）
      await session.defaultSession.clearStorageData({ storages: ['cachestorage', 'shadercache'] })
      // 段位徽章也一起清：下次进战绩页会重新从 CDragon 拉（顺带成了「换赛季手动更新」的入口）
      await clearEmblemCache()
      return true
    } catch {
      return false
    }
  })

  // 「未连接」卡片上的「手动选择路径」：让用户指定英雄联盟安装目录，
  // 存到 userData，之后发现 LCU 凭证时会把这里一起算进候选目录
  ipcMain.handle('lcu:pickPath', async () => {
    const result = await dialog.showOpenDialog({
      title: '选择英雄联盟安装目录',
      properties: ['openDirectory']
    })
    if (result.canceled || !result.filePaths.length) return null
    const chosen = result.filePaths[0]
    try {
      await writeFile(
        join(app.getPath('userData'), 'lcu-path.json'),
        JSON.stringify({ path: chosen }, null, 2),
        'utf8'
      )
    } catch {
      // 存不下也返回，至少这次能用它去发现
    }
    return chosen
  })

  // 国服官方英雄统计（101.qq.com）：胜率/登场率/Ban 率/梯队 + 本地每日快照（算涨跌与走势）
  ipcMain.handle(
    'championStats',
    (_event, options: { lane?: StatsLane; sort?: StatsSort; force?: boolean }) =>
      getChampionStats(options ?? {})
  )

  // 国服官方推荐出装 / 推荐符文（101 数据站，按英雄 + 分路）
  ipcMain.handle(
    'championStrategy',
    (_event, options: { championId: number; lane?: string; itier?: number }) =>
      getChampionStrategy(options ?? { championId: 0 })
  )

  // 设置：先读盘再应用，然后建窗口（托盘/登录项要在窗口出现前就位）
  const bootSettings = loadAppSettings()
  applySystemSettings(bootSettings)

  // 自动化引擎：总开关开着就启动（它自己会去发现 LCU 凭证）
  if (loadAutomation().master) startAutomationEngine()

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

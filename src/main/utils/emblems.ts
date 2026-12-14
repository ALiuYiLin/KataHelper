import { app, nativeImage, net, protocol } from 'electron'
import { mkdir, readFile, rm, stat, writeFile } from 'fs/promises'
import { join } from 'path'
import { pathToFileURL } from 'url'

/**
 * 段位徽章：**按需从 Community Dragon 下载 → 缓存进 userData → 用自定义协议喂给渲染层**。
 *
 * 为什么不再打包本地 png（原来是 `assets/images/rank/Rank=*.png`，10 张 4.89 MB）：
 * 徽章会随赛季/版本改版，打包的图每次都得手动换。而现成的远程源只有一个：
 *
 * | 来源 | 段位徽章 | 实测 |
 * | --- | --- | --- |
 * | Riot Data Dragon | ❌ | `img/ranked-emblem/*`、`img/emblem/*` 全 403（DDragon 只有英雄/装备/头像/技能/符文） |
 * | LCU 本地 assets | ❌ | `ranked-emblem/emblem-gold.png` → 400 `Failed to serve`（但 `champion-icons/*` 是 200，说明服务本身支持图片） |
 * | 腾讯官方 CDN（game.gtimg.cn） | ❌ | 官方清单只有 LOGO/皮肤/英雄/道具，段位路径全 404 |
 * | **Community Dragon** | ✅ 10 个 | 实测 10 张全部可取（33 KB ~ 230 KB） |
 *
 * CDragon 是境外第三方、且有偶发 SSL/EOF 失败（实测同图连击 12 次失败 1 次），所以这里：
 * 下载带重试、落盘缓存、之后**完全离线**可用；缓存超过 TTL 在下次请求时静默更新，更新失败继续用旧图。
 * 渲染层只认 `kata-emblem://emblem/{tier}.png`，拿不到图就让 `<img>` 报错走占位。
 *
 * 另外：CDragon 的原始图是 1280×720 / 2560×1440 的**大画布**，图案只占中间 15%~28%，
 * 直接塞进 51px 的卡片里只剩十几像素（用户看到的「段位图标太小」）。所以下载后先用
 * `nativeImage` 量出 alpha 包围盒并裁掉四周透明留白，缓存到 `emblems/trimmed/`，
 * 协议返回的是裁好的图。
 */

/** 自定义协议名。渲染层拼 `kata-emblem://emblem/{tier}.png`，CSP 的 img-src 里也放行它 */
export const EMBLEM_SCHEME = 'kata-emblem'

/** 10 个段位（小写资源名，对应 CDragon 的 `emblem-{tier}.png`） */
const TIERS = [
  'iron',
  'bronze',
  'silver',
  'gold',
  'platinum',
  'emerald',
  'diamond',
  'master',
  'grandmaster',
  'challenger'
] as const

type Tier = (typeof TIERS)[number]

const BASE =
  'https://raw.communitydragon.org/latest/plugins/rcp-fe-lol-static-assets/global/default/images/ranked-emblem'

/** 缓存 14 天后在下次请求时静默更新，赛季换徽章不需要手动做什么 */
const TTL_MS = 14 * 24 * 60 * 60 * 1000
/** CDragon 偶发失败，重试几次基本都能成 */
const ATTEMPTS = 3
const TIMEOUT_MS = 15_000

function cacheDir(): string {
  return join(app.getPath('userData'), 'emblems')
}

function cacheFile(tier: Tier): string {
  return join(cacheDir(), `${tier}.png`)
}

/** 裁掉透明留白后的缓存文件（协议真正返回的是这张） */
function trimmedFile(tier: Tier): string {
  return join(cacheDir(), 'trimmed', `${tier}.png`)
}

function isTier(value: string): value is Tier {
  return (TIERS as readonly string[]).includes(value)
}

/**
 * 必须在 **app ready 之前**调用：`standard: true` 决定 `kata-emblem://emblem/gold.png`
 * 能不能按标准 URL 解析（host + path），否则 `protocol.handle` 里拿不到路径。
 */
export function registerEmblemScheme(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: EMBLEM_SCHEME,
      privileges: { standard: true, secure: true, supportFetchAPI: true }
    }
  ])
}

/** 单张下载：校验状态码 + PNG 头，避免把错误页写进缓存 */
async function download(tier: Tier): Promise<Buffer> {
  let lastError: unknown
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    try {
      // 用 Electron 的 net.fetch（Chromium 网络栈）而不是 axios：
      // 它不受 HTTP_PROXY/HTTPS_PROXY 环境变量影响，和渲染层图片走同一套系统代理
      const response = await net.fetch(`${BASE}/emblem-${tier}.png`, {
        signal: AbortSignal.timeout(TIMEOUT_MS)
      })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const buffer = Buffer.from(await response.arrayBuffer())
      if (buffer.length < 1024 || buffer[0] !== 0x89 || buffer[1] !== 0x50) {
        throw new Error(`返回的不是 PNG（${buffer.length} B）`)
      }
      return buffer
    } catch (error) {
      lastError = error
      if (attempt < ATTEMPTS) {
        await new Promise((resolve) => setTimeout(resolve, 400 * attempt))
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error('段位徽章下载失败')
}

/** 同一个段位的并发请求合并成一次（首屏 5 张卡可能同时打进来） */
const inFlight = new Map<Tier, Promise<string>>()

/**
 * 把 PNG 四周的透明留白裁掉。
 *
 * CDragon 的徽章原图是 1280×720 / 2560×1440 的大画布，图案只占中间 15%~28%，
 * 渲染层 `object-contain` 到 51px 盒子里就只剩十几像素 —— 看起来「段位图标太小」。
 * `nativeImage.toBitmap()` 是 BGRA，扫 alpha 通道求包围盒，再 `crop` 成紧凑图。
 * 纯透明（没有图案）或本来就贴边时原样返回。
 */
function trimTransparent(buffer: Buffer): Buffer {
  const image = nativeImage.createFromBuffer(buffer)
  const { width, height } = image.getSize()
  if (!width || !height) return buffer

  const bitmap = image.toBitmap()
  if (bitmap.length < width * height * 4) return buffer

  let minX = width
  let minY = height
  let maxX = -1
  let maxY = -1
  for (let y = 0; y < height; y++) {
    const row = y * width * 4
    for (let x = 0; x < width; x++) {
      if (bitmap[row + x * 4 + 3] === 0) continue
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (y < minY) minY = y
      if (y > maxY) maxY = y
    }
  }

  if (maxX < minX || maxY < minY) return buffer
  if (minX === 0 && minY === 0 && maxX === width - 1 && maxY === height - 1) return buffer

  return image
    .crop({ x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 })
    .toPNG()
}

/** 确保 `trimmed/{tier}.png` 存在（旧缓存只有原图，首次请求时补裁一次） */
async function ensureTrimmed(tier: Tier, rawFile: string): Promise<string> {
  const target = trimmedFile(tier)
  const cached = await stat(target).catch(() => null)
  if (cached) return target

  const trimmed = trimTransparent(await readFile(rawFile))
  await mkdir(join(cacheDir(), 'trimmed'), { recursive: true })
  await writeFile(target, trimmed)
  return target
}

/**
 * 确保缓存里有这张图并返回本地路径。
 * 有缓存且没过期 → 直接用；过期 → 先试更新，失败就继续用旧图；没有缓存且下载失败 → 抛错。
 */
export function ensureEmblem(tier: Tier, force = false): Promise<string> {
  const running = inFlight.get(tier)
  if (running) return running

  const task = (async (): Promise<string> => {
    const file = cacheFile(tier)
    const info = await stat(file).catch(() => null)
    if (info && !force && Date.now() - info.mtimeMs < TTL_MS) return ensureTrimmed(tier, file)

    try {
      const buffer = await download(tier)
      await mkdir(cacheDir(), { recursive: true })
      await writeFile(file, buffer)
      // 原图换了，旧的裁切缓存作废
      await rm(trimmedFile(tier), { force: true })
      return await ensureTrimmed(tier, file)
    } catch (error) {
      if (info) {
        console.warn(`[emblems] ${tier} 更新失败，继续用缓存：`, (error as Error).message)
        return ensureTrimmed(tier, file)
      }
      throw error
    }
  })()

  inFlight.set(
    tier,
    task.finally(() => inFlight.delete(tier))
  )
  return inFlight.get(tier) as Promise<string>
}

/** app ready 之后调用，把协议挂上 */
export function registerEmblemProtocol(): void {
  protocol.handle(EMBLEM_SCHEME, async (request) => {
    const tier = new URL(request.url).pathname
      .replace(/^\/+/, '')
      .replace(/\.png$/i, '')
      .toLowerCase()

    if (!isTier(tier)) {
      return new Response(`unknown tier: ${tier}`, { status: 404 })
    }

    try {
      const file = await ensureEmblem(tier)
      return await net.fetch(pathToFileURL(file).toString())
    } catch (error) {
      // 交给渲染层的 <img> @error 走占位，不弹任何东西
      console.warn(`[emblems] ${tier} 取图失败：`, (error as Error).message)
      return new Response('', { status: 502 })
    }
  })
}

/** 「清除缓存」时一起删掉，下次渲染会重新拉（顺带成了「徽章更新」的手动入口） */
export async function clearEmblemCache(): Promise<void> {
  await rm(cacheDir(), { recursive: true, force: true })
}

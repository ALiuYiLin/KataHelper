import http from 'node:http'
import path, { resolve } from 'path'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import type { Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import { createSvgIconsPlugin } from 'vite-plugin-svg-icons'

/**
 * 开发期 IPC 桥的同源代理：`/__bridge/*` → 主进程 `src/main/devBridge.ts`（127.0.0.1:5178）。
 *
 * 为什么不直连：Chrome 会把「页面 → 127.0.0.1:5178」当成跨站点 / 本地网络访问拦掉
 * （表现为 `TypeError: Failed to fetch`，且没有 CORS 细节）。走 Vite 同源路径就没有这问题。
 */
function kataBridgeProxy(): Plugin {
  // eslint-disable-next-line
  return {
    name: 'kata-bridge-proxy',
    configureServer(server) {
      server.middlewares.use('/__bridge', (req, res) => {
        const upstream = http.request(
          {
            host: '127.0.0.1',
            port: 5178,
            path: (req.url ?? '/').replace(/^\/__bridge/, '') || '/',
            method: req.method,
            headers: { ...req.headers, host: '127.0.0.1:5178' }
          },
          (upstreamRes) => {
            res.writeHead(upstreamRes.statusCode ?? 502, upstreamRes.headers)
            upstreamRes.pipe(res)
          }
        )
        upstream.on('error', () => {
          res.writeHead(502, { 'content-type': 'application/json' })
          res.end(JSON.stringify({ ok: false, error: '桥未启动（dev 主进程没在跑？）' }))
        })
        req.pipe(upstream)
      })
    }
  }
}

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()],
    build: {
      rollupOptions: {
        // ws 的可选加速依赖（bufferutil / utf-8-validate）静态 require，被 bundle 会解析失败
        external: ['ws', 'bufferutil', 'utf-8-validate']
      }
    }
  },
  preload: {
    plugins: [externalizeDepsPlugin()]
  },
  renderer: {
    resolve: {
      alias: {
        '@renderer': resolve('src/renderer/src')
      }
    },
    plugins: [
      kataBridgeProxy(),
      vue(),
      createSvgIconsPlugin({
        iconDirs: [path.resolve(__dirname, 'src/renderer/src/assets/icons')],
        symbolId: 'icon-[dir]-[name]'
      })
    ]
  }
})

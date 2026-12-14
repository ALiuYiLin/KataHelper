import http from 'node:http'
import path, { resolve } from 'path'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import type { Plugin, PluginOption } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import VueDevTools from 'vite-plugin-vue-devtools'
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

/*
 * packages/* 是 npm 软链进来的工作区包：Vite/Rollup 解析软链后拿到的是真实路径
 * `C:/code/kata-helper/packages/...`，**不含 node_modules**，于是
 * @rollup/plugin-commonjs 默认的 `include: [/node_modules/]` 不会转换它们。
 * 而包的 preload 产物是 CJS（Electron 的 preload 只认 CJS 最稳），
 * 不转换就会报 `"createBridge" is not exported by ".../dist/preload/index.js"`。
 * 这里把 `packages/` 也纳入 commonjs 转换范围。
 */
const WORKSPACE_COMMONJS_INCLUDE = [/node_modules/, /[\\/]packages[\\/]/]

/**
 * 把「运行时返回插件数组、类型却是单个 `PluginOption`」的插件摊平。
 *
 * `vite-plugin-vue-devtools` 的 `.d.ts` 写的是 `PluginOption`（一个 Thenable），
 * 实际 `dist/vite.js` 返回 `[inspect, 组件检查器, 主插件]` 数组。类型上不能直接展开，
 * 运行时也不能把数组塞进 `plugins` 当嵌套数组（electron-vite 的 mergeConfig 会丢，
 * tailwindcss 那条注释就是同一个坑的实测记录）。
 */
function asPluginArray(option: PluginOption): PluginOption[] {
  return Array.isArray(option) ? option : [option]
}

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()],
    build: {
      commonjsOptions: { include: WORKSPACE_COMMONJS_INCLUDE },
      rollupOptions: {
        // ws 的可选加速依赖（bufferutil / utf-8-validate）静态 require，被 bundle 会解析失败
        external: ['ws', 'bufferutil', 'utf-8-validate']
      }
    }
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    build: {
      commonjsOptions: { include: WORKSPACE_COMMONJS_INCLUDE }
    }
  },
  renderer: {
    resolve: {
      alias: {
        '@renderer': resolve('src/renderer/src'),
        // shadcn-vue 生成的组件固定 `import { X } from 'lucide-vue-next'`；
        // 本仓库已装新的包名 `@lucide/vue`（同一套 lucide 图标、同名导出），
        // 用它挡掉重复依赖，生成的组件不用改一行 import。
        'lucide-vue-next': '@lucide/vue',
        // shadcn 生态里 `@/lib/utils` 是硬编码的老路径，这里给 `@` 一个等价别名兜住
        '@': resolve('src/renderer/src')
      }
    },
    plugins: [
      kataBridgeProxy(),
      vue(),
      // Tailwind v4 走 Vite 插件（不再是 postcss + tailwind.config.js）。
      // 注意必须展开：`tailwindcss()` 返回的是**插件数组**，直接塞进 plugins 数组
      // 会被 electron-vite 的 mergeConfig 当成一个嵌套数组丢掉（实测：CSS 里
      // `@source` / `@theme` 原样保留、`@layer utilities {}` 为空 —— 插件根本没跑）。
      ...tailwindcss(),
      /*
       * Vue DevTools：dev 下在页面里挂一个浮动面板（iframe 指向 `/__devtools__/`），
       * 能看组件树 / Pinia / 路由 / 组件实际渲染的 props。`apply: 'serve'`，
       * `electron-vite build` 不会把它带进产物。
       *
       * 同样必须展开：它返回的是**插件数组**（vite-plugin-inspect + 组件检查器 + 主插件），
       * 直接塞进去会被 electron-vite 的 mergeConfig 当嵌套数组丢掉（和 tailwindcss 同一个坑）。
       */
      ...asPluginArray(VueDevTools()),
      createSvgIconsPlugin({
        iconDirs: [path.resolve(__dirname, 'src/renderer/src/assets/icons')],
        symbolId: 'icon-[dir]-[name]'
      })
    ]
  }
})

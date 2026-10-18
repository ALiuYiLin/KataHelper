import path, { resolve } from 'path'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import vue from '@vitejs/plugin-vue'
import { createSvgIconsPlugin } from 'vite-plugin-svg-icons'

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()],
    build: {
      rollupOptions: {
        // ws 的可选加速依赖（bufferutil / utf-8-validate）是静态 require 的，
        // 被 bundle 进主进程会报 "Could not resolve bufferutil"，标成 external 交给运行时解析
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
      vue(),
      createSvgIconsPlugin({
        iconDirs: [path.resolve(__dirname, 'src/renderer/src/assets/icons')], //SVG 图标目录
        symbolId: 'icon-[dir]-[name]' //符号ID格式
      })
    ]
  }
})

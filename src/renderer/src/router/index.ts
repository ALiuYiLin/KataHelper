import { createRouter, createWebHistory, RouteLocationRaw } from 'vue-router'

/**
 * 注意：这里**没有**「手动连接」页了。
 * 启动后由 `utils/connection.ts` 自动发现 LCU；没连上时各页面用设计稿 `D6h8C`
 * 的「未连接」状态卡引导用户重新检测 / 手动选择路径。
 */
const routes = [
  {
    path: '/',
    redirect: '/record'
  },
  {
    path: '/record',
    name: 'record',
    component: () => import('@renderer/views/record/index.vue')
  },
  {
    path: '/game',
    name: 'game',
    component: () => import('@renderer/views/game/index.vue')
  },
  {
    path: '/champions',
    name: 'champions',
    component: () => import('@renderer/views/champions/index.vue')
  },
  {
    path: '/rank',
    name: 'rank',
    component: () => import('@renderer/views/rank/index.vue')
  },
  {
    path: '/automation',
    name: 'automation',
    component: () => import('@renderer/views/automation/index.vue')
  },
  {
    path: '/settings',
    name: 'settings',
    component: () => import('@renderer/views/settings/index.vue')
  },
  // 调试页只在 dev 注册（生产构建里这条路由根本不存在）
  ...(import.meta.env.DEV
    ? [
        {
          path: '/debug',
          name: 'debug',
          component: () => import('@renderer/views/debug/index.vue')
        }
      ]
    : [])
]

const router = createRouter({
  history: createWebHistory(),
  routes
})

export const routerPush = (to: RouteLocationRaw): void => {
  router.push(to)
}

export default router

import { useConfigStore } from '@renderer/store/config'
import { createRouter, createWebHistory, RouteLocationRaw } from 'vue-router'
const configStore = useConfigStore()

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
  {
    path: '/connect',
    name: 'connect',
    component: () => import('@renderer/views/connect/index.vue')
  }
]

const router = createRouter({
  history: createWebHistory(),
  routes
})

router.beforeEach((to, _from, next) => {
  if (configStore.appPort.value === null && to.path !== '/connect') {
    next({
      path: '/connect'
    })
    return
  }
  next()
})

export const routerPush = (to: RouteLocationRaw): void => {
  router.push(to)
}

export default router

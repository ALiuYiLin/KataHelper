import './styles/tokens.css'
import './styles/base.css'

import { createApp } from 'vue'
import { createPinia } from 'pinia'
import 'virtual:svg-icons-register'

import App from './App.vue'
import router from './router'
import { initTheme } from './store/theme'

// 挂载前先应用主题（写 <html data-theme>），避免首帧用错主题闪一下
initTheme()

const app = createApp(App)
const pinia = createPinia()
app.use(pinia)

app.use(router)

app.mount('#app')

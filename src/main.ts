import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { Capacitor } from '@capacitor/core'

import App from './App.vue'
import router from './router'
import '@fontsource-variable/inter'
import './styles/main.css'
import { applyActivityColorsToRoot } from '@/utils/activityStyle'

// Project the authoritative TS color map onto CSS custom properties
// so stylesheets can reference them as `var(--color-activity-*)`
// without duplicating the palette.
applyActivityColorsToRoot()

const app = createApp(App)

app.use(createPinia())
app.use(router)

app.mount('#app')

// Native shells receive the OAuth redirect as a deep link; the web build
// doesn't need the listener (or the @capacitor/app chunk).
if (Capacitor.isNativePlatform()) {
  void import('./capacitor-deeplink')
}

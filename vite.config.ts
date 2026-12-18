import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    vue(),
    vueDevTools(),
    VitePWA({
      registerType: 'autoUpdate',
      // `public/` is copied into `dist/`, so globPatterns below already picks up
      // the icons; skip the plugin's own icon/asset injection to avoid duplicate
      // precache entries.
      includeManifestIcons: false,
      workbox: {
        // Precache the app shell. favicon.ico (~250 KB) is left to the network.
        // Of the Inter font subsets only the basic latin one is precached; the
        // rest (latin-ext, cyrillic, greek, …) are fetched on demand via
        // `unicode-range` and cached at runtime below.
        globPatterns: ['**/*.{js,css,html,png,svg}', '**/inter-latin-wght-normal-*.woff2'],
        // SPA history mode: serve the app shell for navigations (e.g. /auth/callback).
        navigateFallback: '/index.html',
        // Never SPA-route the service worker / workbox runtime or the manifest.
        navigateFallbackDenylist: [/^\/sw\.js$/, /^\/workbox-.*\.js$/, /^\/manifest\.webmanifest$/],
        runtimeCaching: [
          {
            // Esri Canvas basemap + reference (label) tiles.
            urlPattern: /^https:\/\/server\.arcgisonline\.com\/ArcGIS\/rest\/services\/Canvas\//,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'basemap-tiles',
              expiration: { maxEntries: 500, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            // Non-precached Inter subsets (hashed, so immutable).
            urlPattern: ({ sameOrigin, url }) => sameOrigin && url.pathname.endsWith('.woff2'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'fonts',
              expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [200] },
            },
          },
        ],
      },
      manifest: {
        id: '/',
        name: 'Strava Activity Map',
        short_name: 'StravaMap',
        description: 'All your Strava activities on one interactive map.',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        theme_color: '#ffffff',
        background_color: '#ffffff',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          {
            src: 'maskable-icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
})

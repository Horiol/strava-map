import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'

// Standalone (not merged with vite.config.ts) so the PWA and devtools
// plugins don't run under Vitest. Keep the `@` alias in sync with
// vite.config.ts.
export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/__tests__/*.{test,spec}.ts'],
    restoreMocks: true,
  },
})

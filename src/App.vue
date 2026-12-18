<template>
  <div class="app">
    <header class="app-header">
      <div class="header-content">
        <RouterLink to="/" class="header-left" aria-label="Activity Map — home">
          <span class="app-logo" aria-hidden="true">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.25"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <path d="M3 17l5 -6l4 4l4 -6l5 7" />
              <circle cx="8" cy="11" r="0.6" fill="currentColor" />
              <circle cx="16" cy="9" r="0.6" fill="currentColor" />
            </svg>
          </span>
          <span class="app-title"> Activity<span class="app-title-accent">Map</span> </span>
        </RouterLink>
        <div class="header-right">
          <HeaderActions />
        </div>
      </div>
    </header>
    <RouterView />
  </div>
</template>

<script setup lang="ts">
import HeaderActions from '@/components/HeaderActions.vue'
</script>

<style>
.app {
  height: 100vh;
  height: 100dvh;
  display: flex;
  flex-direction: column;
  font-family: var(--font-sans);
  background: var(--color-bg);
  color: var(--color-text);
}

.app-header {
  background: var(--glass-bg-strong);
  backdrop-filter: saturate(180%) blur(var(--glass-blur));
  -webkit-backdrop-filter: saturate(180%) blur(var(--glass-blur));
  color: var(--color-text);
  padding: 0 var(--space-4);
  padding-top: env(safe-area-inset-top);
  border-bottom: 1px solid var(--color-border);
  z-index: var(--z-header);
  position: relative;
}

.header-content {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 0 auto;
  height: var(--header-height);
}

.header-left {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  color: inherit;
  text-decoration: none;
  border-radius: var(--radius-sm);
}

.app-logo {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: var(--radius-md);
  background: var(--gradient-brand);
  color: #fff;
  box-shadow: var(--shadow-brand);
}

.app-logo svg {
  width: 20px;
  height: 20px;
}

.app-title {
  font-size: var(--font-size-lg);
  font-weight: 700;
  letter-spacing: -0.02em;
}

.app-title-accent {
  color: var(--color-brand);
}

.header-right {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

/* Shared header button look — used by HeaderActions. */
.header-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  height: 36px;
  min-width: 36px;
  padding: 0 var(--space-3);
  border-radius: var(--radius-full);
  border: 1px solid var(--color-border);
  background: var(--color-surface-2);
  color: var(--color-text);
  font: inherit;
  font-size: var(--font-size-sm);
  font-weight: 500;
  cursor: pointer;
  transition:
    background-color var(--duration-fast) var(--ease-out),
    border-color var(--duration-fast) var(--ease-out),
    transform var(--duration-fast) var(--ease-out);
}

.header-button:hover:not(:disabled) {
  background: var(--color-surface);
  border-color: var(--color-border-strong);
}

.header-button:active:not(:disabled) {
  transform: scale(0.97);
}

.header-button.icon-only {
  padding: 0;
  width: 36px;
}

.header-button:disabled {
  opacity: 0.6;
  cursor: progress;
}
</style>

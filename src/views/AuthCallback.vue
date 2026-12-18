<script setup lang="ts">
import { onMounted } from 'vue'
import { useRoute, useRouter, type LocationQueryValue } from 'vue-router'
import { stravaConfig } from '@/config/strava'
import { StravaService } from '@/services/strava'

const route = useRoute()
const router = useRouter()
const stravaService = new StravaService(stravaConfig)

const firstQueryValue = (value: LocationQueryValue | LocationQueryValue[] | undefined) =>
  (Array.isArray(value) ? value[0] : value) ?? null

// Send the user back home, optionally with an error that HomeView shows as a toast.
const finish = (authError?: string) =>
  router.replace(authError ? { path: '/', query: { auth_error: authError } } : { path: '/' })

onMounted(async () => {
  // Strava redirects with `?error=access_denied` when the user cancels the consent screen.
  const stravaError = firstQueryValue(route.query.error)
  if (stravaError) {
    await finish(`Authentication failed: ${stravaError}`)
    return
  }

  const code = firstQueryValue(route.query.code)
  if (!code) {
    await finish('Authentication failed: no authorization code received from Strava')
    return
  }

  try {
    await stravaService.exchangeCodeForToken(code)
  } catch (err) {
    await finish(err instanceof Error ? err.message : 'Authentication failed')
    return
  }

  await finish()
})
</script>

<template>
  <div class="auth-callback" role="status" aria-live="polite">
    <div class="callback-card">
      <div class="callback-logos" aria-hidden="true">
        <span class="callback-logo callback-logo--app">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2.25"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="M3 17l5 -6l4 4l4 -6l5 7" />
          </svg>
        </span>
        <span class="callback-dots"><span></span><span></span><span></span></span>
        <span class="callback-logo callback-logo--strava">
          <svg viewBox="0 0 24 24" fill="currentColor">
            <path
              d="M15.387 17.944l-2.089-4.116h-3.065L15.387 24l5.15-10.172h-3.066M9.644 10.72L12.538 5l2.87 5.72h3.18L12.538 0 6.4 10.72h3.244"
            />
          </svg>
        </span>
      </div>
      <h2>Connecting to Strava</h2>
      <p>Hang tight while we finish signing you in…</p>
    </div>
  </div>
</template>

<style scoped>
.auth-callback {
  flex: 1;
  min-height: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--space-5);
  text-align: center;
  background:
    radial-gradient(ellipse at top left, rgba(252, 76, 2, 0.14), transparent 55%),
    radial-gradient(ellipse at bottom right, rgba(255, 138, 61, 0.12), transparent 55%),
    linear-gradient(180deg, var(--color-bg) 0%, var(--color-surface) 100%);
}

.callback-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-6) var(--space-7);
  background: var(--glass-bg);
  backdrop-filter: blur(var(--glass-blur));
  -webkit-backdrop-filter: blur(var(--glass-blur));
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-float);
}

.callback-logos {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  margin-bottom: var(--space-3);
}

.callback-logo {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 48px;
  border-radius: var(--radius-md);
  color: #fff;
  box-shadow: var(--shadow-brand);
}

.callback-logo svg {
  width: 26px;
  height: 26px;
}

.callback-logo--app {
  background: var(--gradient-brand);
}

.callback-logo--strava {
  background: #fc4c02;
}

.callback-dots {
  display: inline-flex;
  gap: 6px;
}

.callback-dots span {
  width: 6px;
  height: 6px;
  border-radius: var(--radius-full);
  background: var(--color-brand);
  animation: dot-bounce 1.2s ease-in-out infinite;
}

.callback-dots span:nth-child(2) {
  animation-delay: 0.15s;
}

.callback-dots span:nth-child(3) {
  animation-delay: 0.3s;
}

@keyframes dot-bounce {
  0%,
  80%,
  100% {
    opacity: 0.25;
    transform: translateY(0);
  }
  40% {
    opacity: 1;
    transform: translateY(-4px);
  }
}

.callback-card h2 {
  font-size: var(--font-size-xl);
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--color-text);
}

.callback-card p {
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}
</style>

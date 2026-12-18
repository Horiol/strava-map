<script setup lang="ts">
import { Capacitor } from '@capacitor/core'
import { useRouter } from 'vue-router'
import { onMounted } from 'vue'
import { stravaConfig } from '@/config/strava'
import { StravaService } from '@/services/strava'

const router = useRouter()
const stravaService = new StravaService(stravaConfig)

onMounted(async () => {
  const urlParams = new URLSearchParams(window.location.search)
  const code = urlParams.get('code')

  console.log('AuthCallback component mounted')
  console.log('URL search params:', window.location.search)
  console.log('Authorization code:', code)
  console.log('Is native platform:', Capacitor.isNativePlatform())
  console.log('User agent:', navigator.userAgent)

  if (code) {
    await stravaService.exchangeCodeForToken(code)
    router.push('/')
    // if (Capacitor.isNativePlatform()) {
    //   router.push('/');
    // } else {
    //   console.log('Authorization code received in browser');
    //   tryOpenNativeApp(code);
    // }
  } else {
    console.error('No authorization code found in URL')
    setTimeout(() => {
      router.push('/')
    }, 2000)
  }
})

const tryOpenNativeApp = (code: string) => {
  const isAndroid = /Android/i.test(navigator.userAgent)
  const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent)

  if (isAndroid || isIOS) {
    console.log('Mobile browser detected, attempting to open native app')

    // Try to open the native app
    const nativeUrl = `stravamap://auth/callback?code=${code}`

    // Create a hidden iframe to attempt app launch
    const iframe = document.createElement('iframe')
    iframe.style.display = 'none'
    iframe.src = nativeUrl
    document.body.appendChild(iframe)

    // Fallback timer - if app doesn't open, continue with web flow
    const fallbackTimer = setTimeout(() => {
      console.log('Native app not available, continuing with web flow')
      handleWebAuth(code)
      document.body.removeChild(iframe)
    }, 2500)

    // If the page loses focus, assume app opened successfully
    const handleVisibilityChange = () => {
      if (document.hidden) {
        console.log('Page hidden, app likely opened')
        clearTimeout(fallbackTimer)
        document.removeEventListener('visibilitychange', handleVisibilityChange)
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)

    // Additional fallback for older browsers
    window.addEventListener(
      'blur',
      () => {
        clearTimeout(fallbackTimer)
      },
      { once: true },
    )
  } else {
    // Desktop browser - just handle web auth
    console.log('Desktop browser detected')
    handleWebAuth(code)
  }
}

const handleWebAuth = (code: string) => {
  console.log('Handling web authentication with code:', code)
  // Redirect to home page after processing
  setTimeout(() => {
    router.push('/')
  }, 1500)
}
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

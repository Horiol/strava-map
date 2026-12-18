import { markRaw, ref } from 'vue'
import { defineStore } from 'pinia'
import { StravaService } from '@/services/strava'
import { stravaConfig } from '@/config/strava'

/**
 * Authentication state and the app's single `StravaService` instance.
 * Every view and store talks to Strava through `service`, so the token
 * loaded/refreshed/cleared by one is seen by all.
 */
export const useAuthStore = defineStore('auth', () => {
  // markRaw: the service is a plain class with an axios client inside; it
  // must not be wrapped in a reactive proxy.
  const service = markRaw(new StravaService(stravaConfig))

  const isAuthenticated = ref(service.isAuthenticated())

  /** Re-read the token state from the service (it can clear it on its own, e.g. a failed refresh). */
  function syncAuthState() {
    isAuthenticated.value = service.isAuthenticated()
  }

  /** Redirect the browser to Strava's consent screen. */
  function login() {
    window.location.href = service.getAuthUrl()
  }

  /** Exchange the OAuth `code` from the callback for tokens. Throws on failure. */
  async function handleCallback(code: string) {
    try {
      await service.exchangeCodeForToken(code)
    } finally {
      syncAuthState()
    }
  }

  /** Drop the tokens and the cached activities (IndexedDB). */
  async function logout() {
    try {
      await service.logout()
    } finally {
      isAuthenticated.value = false
    }
  }

  return { service, isAuthenticated, syncAuthState, login, handleCallback, logout }
})

import { App as CapacitorApp } from '@capacitor/app'
import { stravaConfig } from '@/config/strava'
import router from './router'

/**
 * In-app route path for a URL. For http(s) that's the pathname; for custom
 * schemes (`stravamap://auth/callback`) the "host" is really the first path
 * segment, so it is kept. Older WebViews parse such URLs with an empty host
 * and a `//auth/callback` pathname, hence the slash collapsing.
 */
const routePath = (url: URL): string => {
  const isWeb = url.protocol === 'http:' || url.protocol === 'https:'
  const path = isWeb ? url.pathname : `/${url.host}${url.pathname}`
  return path.replace(/\/{2,}/g, '/')
}

/**
 * Turn an incoming deep link into an in-app route (path + query).
 * Links pointing at the OAuth `redirectUri` map onto its route; anything
 * else falls back to the link's own path.
 */
export const deepLinkToRoute = (rawUrl: string): string | null => {
  let url: URL
  let redirect: URL
  try {
    url = new URL(rawUrl)
    redirect = new URL(stravaConfig.redirectUri)
  } catch {
    return null
  }

  const redirectBase = `${redirect.protocol}//${redirect.host}${redirect.pathname}`
  const path = rawUrl.startsWith(redirectBase) ? routePath(redirect) : routePath(url)
  return `${path}${url.search}${url.hash}`
}

// Listen for deep link redirects (OAuth callback)
CapacitorApp.addListener('appUrlOpen', (event: { url: string }) => {
  const target = deepLinkToRoute(event.url)
  if (target) {
    router.push(target)
  }
})

import { createRouter, createWebHistory } from 'vue-router'

import HomeView from '../views/HomeView.vue'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  // history: createMemoryHistory(),
  routes: [
    {
      path: '/',
      name: 'HomeView',
      component: HomeView,
    },
    {
      path: '/auth/callback',
      name: 'AuthCallback',
      // Only visited once per sign-in: keep it out of the initial chunk.
      component: () => import('../views/AuthCallback.vue'),
    },
  ],
})

export default router

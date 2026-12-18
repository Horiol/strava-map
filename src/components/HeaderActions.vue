<template>
  <div v-if="isAuthenticated" class="auth-controls">
    <button
      @click="activitiesStore.refresh()"
      class="header-button icon-only refresh-button"
      :class="{ spinning: loading }"
      :disabled="loading"
      :title="loading ? 'Syncing…' : 'Sync new activities'"
      :aria-label="loading ? 'Syncing activities' : 'Sync new activities'"
      type="button"
    >
      <svg
        viewBox="0 0 24 24"
        width="18"
        height="18"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
        focusable="false"
      >
        <path d="M20 11a8.1 8.1 0 0 0 -15.5 -2m-.5 -4v4h4" />
        <path d="M4 13a8.1 8.1 0 0 0 15.5 2m.5 4v-4h-4" />
      </svg>
    </button>
    <button @click="handleLogout" class="header-button logout-button" type="button">
      <svg
        viewBox="0 0 24 24"
        width="16"
        height="16"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
        focusable="false"
      >
        <path
          d="M14 8v-2a2 2 0 0 0 -2 -2h-7a2 2 0 0 0 -2 2v12a2 2 0 0 0 2 2h7a2 2 0 0 0 2 -2v-2"
        />
        <path d="M9 12h12l-3 -3" />
        <path d="M18 15l3 -3" />
      </svg>
      <span class="logout-label">Log out</span>
    </button>
  </div>
</template>

<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { useAuthStore } from '@/stores/auth'
import { useActivitiesStore } from '@/stores/activities'

const authStore = useAuthStore()
const activitiesStore = useActivitiesStore()
const { isAuthenticated } = storeToRefs(authStore)
const { loading } = storeToRefs(activitiesStore)

const handleLogout = async () => {
  await authStore.logout()
  activitiesStore.reset()
}
</script>

<style scoped>
.auth-controls {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

.refresh-button.spinning svg {
  animation: refresh-spin 1s linear infinite;
}

@keyframes refresh-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (max-width: 768px) {
  .logout-label {
    display: none;
  }

  .logout-button {
    width: 36px;
    padding: 0;
  }
}
</style>

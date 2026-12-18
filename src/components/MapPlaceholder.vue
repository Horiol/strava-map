<template>
  <!-- Shown while the Leaflet map chunk loads: same surface as the map, so there's no flash. -->
  <div class="map-placeholder" aria-hidden="true"></div>
</template>

<style scoped>
.map-placeholder {
  height: 100%;
  width: 100%;
  background: var(--color-surface);
}
</style>

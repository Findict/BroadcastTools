<script setup lang="ts">
import { countryName, flagUrl } from '../flags'

defineProps<{ code: string | null }>()
</script>

<template>
  <span v-if="code && flagUrl(code)" class="flag-icon" :title="countryName(code)"><img :src="flagUrl(code)" :alt="countryName(code)" width="24" height="18" loading="lazy" /></span>
</template>

<style scoped>
.flag-icon {
  display: inline-block;
  flex: none;
  width: 1.5em;
  height: 1.125em;
  overflow: hidden;
  vertical-align: middle;
  border-radius: 0.15em;
}

/*
 * Flags consist of layers, such as red and black on top of yellow. Rounding the image itself rounds each layer, and then
 * the lowest one shines through as a thin line. The filter does nothing but make one picture of them first.
 */
img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  filter: brightness(1);
}
</style>

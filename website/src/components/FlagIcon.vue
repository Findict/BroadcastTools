<script setup lang="ts">
import { countryName, flagUrl } from '../flags'

defineProps<{ code: string | null }>()
</script>

<template>
  <img v-if="code && flagUrl(code)" :src="flagUrl(code)" :alt="countryName(code)" :title="countryName(code)" width="24" height="18" loading="lazy" />
</template>

<style scoped>
img {
  flex: none;
  width: 1.5em;
  height: 1.125em;
  object-fit: cover;
  border-radius: 0.15em;
}
</style>

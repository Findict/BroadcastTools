<script setup lang="ts">
import type { SeasonView } from '../../shared/standings'
import { formatCountdown, formatDay, formatTime, seasonName } from '../format'
import FlagIcon from './FlagIcon.vue'

defineProps<{ view: SeasonView }>()
</script>

<template>
  <RouterLink v-if="view.nextRace" :to="`/races/${view.nextRace.id}`" class="panel next">
    <FlagIcon :code="view.nextRace.flagCode" class="flag" />
    <span class="what">
      <span class="when"><span class="label">Next race · {{ seasonName(view.season) }}</span><span class="badge lime">{{ formatCountdown(view.nextRace.startTime!) }}</span></span>
      <strong>{{ view.nextRace.title }}</strong>
      <span class="muted">{{ formatDay(view.nextRace.startTime!) }}, {{ formatTime(view.nextRace.startTime!) }}</span>
    </span>
  </RouterLink>
</template>

<style scoped>
.next {
  display: flex;
  gap: 1rem;
  align-items: center;
  padding: 1rem;
  color: inherit;
  text-decoration: none;
}

.next:hover {
  border-color: var(--teal);
}

.flag {
  font-size: 2rem;
}

.when {
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem 0.6rem;
  align-items: center;
  justify-content: space-between;
}

.what {
  display: grid;
  flex: 1;
  min-width: 0;
}

strong {
  font: italic 800 1.6rem/1.1 var(--heavy);
}
</style>

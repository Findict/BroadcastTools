<script setup lang="ts">
import { ref } from 'vue'
import type { SeasonView } from '../../shared/standings'
import { formatCountdown, formatDay, formatTime, seasonName } from '../format'
import AppIcon from './AppIcon.vue'
import CalendarDialog from './CalendarDialog.vue'
import FlagIcon from './FlagIcon.vue'

defineProps<{ view: SeasonView }>()

const isAddingToCalendar = ref(false)
</script>

<template>
  <section v-if="view.nextRace" class="panel next">
    <RouterLink :to="`/races/${view.nextRace.id}`" class="race">
      <FlagIcon :code="view.nextRace.flagCode" class="flag" />
      <span class="what">
        <span class="label">Next race · {{ seasonName(view.season) }}</span>
        <strong>{{ view.nextRace.title }}</strong>
        <span class="muted">{{ formatDay(view.nextRace.startTime!) }}, {{ formatTime(view.nextRace.startTime!) }}</span>
        <span class="badge lime">{{ formatCountdown(view.nextRace.startTime!) }}</span>
      </span>
    </RouterLink>
    <button class="button square" aria-label="Add to calendar" title="Add to calendar" @click="isAddingToCalendar = true"><AppIcon name="calendar" /></button>
    <CalendarDialog v-if="isAddingToCalendar" :season="view.season" :race="view.nextRace" @close="isAddingToCalendar = false" />
  </section>
</template>

<style scoped>
.next {
  display: flex;
  align-items: center;
  padding-right: 1rem;
}

.race {
  display: flex;
  flex: 1;
  gap: 1rem;
  align-items: center;
  min-width: 0;
  padding: 1rem;
  color: inherit;
  text-decoration: none;
}

.next:has(.race:hover) {
  border-color: var(--teal);
}

.flag {
  font-size: 2rem;
}

.what {
  display: grid;
  flex: 1;
  grid-template-columns: minmax(0, 1fr) auto;
  column-gap: 1rem;
  align-items: center;
  min-width: 0;
}

.what > :not(.badge) {
  grid-column: 1;
}

.badge {
  grid-row: 1 / span 3;
  grid-column: 2;
}

@media (max-width: 40rem) {
  .badge {
    grid-row: 4;
    grid-column: 1;
    justify-self: start;
    margin-top: 0.4rem;
  }
}

strong {
  font: italic 800 1.6rem/1.1 var(--heavy);
}
</style>

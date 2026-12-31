<script setup lang="ts">
import { computed } from 'vue'
import type { Race } from '../../shared/league'
import { formatCountdown, formatDate, formatDay, formatTime, isUpcoming, plural, seasonName } from '../format'
import { useLeague } from '../store'
import FlagIcon from './FlagIcon.vue'
import PageHeader from './PageHeader.vue'
import WatchLink from './WatchLink.vue'

/** The top of the page of a race, or with a title of its own that of something about that race. The slot is for buttons. */
const props = defineProps<{ race: Race; title?: string }>()

const league = useLeague()
const view = computed(() => league.value.getSeason(props.race.seasonId)!)
const details = computed(() => {
  const { startTime, laps } = props.race
  const when = startTime === null ? 'No date yet' : isUpcoming(props.race) ? `${formatDay(startTime)}, ${formatTime(startTime)}` : formatDate(startTime)
  return [when, laps && !props.title ? plural(laps, 'lap') : null].filter(Boolean).join(' · ')
})
</script>

<template>
  <PageHeader :title="title ?? race.title">
    <template #picture><FlagIcon :code="race.flagCode" class="flag" /></template>
    <template #above>
      <RouterLink v-if="title" :to="`/races/${race.id}`">{{ race.title }}, {{ seasonName(view.season) }}</RouterLink>
      <template v-else>
        <RouterLink :to="`/seasons/${view.season.id}?tab=races`">{{ seasonName(view.season) }}</RouterLink>
        <template v-if="race.roundNumber !== null"> · Round {{ race.roundNumber }} of {{ view.races.length }}</template>
      </template>
    </template>
    <template #details>{{ details }}<span v-if="isUpcoming(race)" class="badge lime">{{ formatCountdown(race.startTime!) }}</span></template>
    <WatchLink v-if="race.videoId && !title" :id="race.videoId" :title="race.title" />
    <div class="row"><slot /></div>
  </PageHeader>
</template>

<style scoped>
.flag {
  font-size: 2.7rem;
  box-shadow: 0 2px 6px rgb(0 0 0 / 50%);
}

.row:empty {
  display: none;
}

@media (min-width: 48rem) {
  .flag {
    font-size: 4.6rem;
  }
}
</style>

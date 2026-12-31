<script setup lang="ts">
import { computed } from 'vue'
import type { Race } from '../../shared/league'
import { formatDate } from '../format'
import { useLeague } from '../store'
import RankRow from './RankRow.vue'
import WatchLink from './WatchLink.vue'

const props = defineProps<{ race: Race; isNext?: boolean }>()

const league = useLeague()
const winner = computed(() => {
  const result = league.value.getResults(props.race.id).find((r) => r.position === 1)
  return result && league.value.drivers.get(result.driverId)
})
</script>

<template>
  <RankRow
    :position="race.roundNumber ?? '–'"
    :name="race.title"
    :flag-code="race.flagCode"
    :sub="[race.startTime ? formatDate(race.startTime) : 'No date yet', winner ? `Won by ${winner.name}` : null].filter(Boolean).join(' · ')"
    :to="`/races/${race.id}`"
    class="race"
  >
    <span v-if="isNext" class="badge lime">Next</span>
    <WatchLink v-if="race.videoId" :id="race.videoId" :title="race.title" is-small />
  </RankRow>
</template>

<style scoped>
.race :deep(.position) {
  color: var(--muted);
}
</style>

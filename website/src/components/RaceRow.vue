<script setup lang="ts">
import { computed } from 'vue'
import type { Race } from '../../shared/league'
import { formatDate } from '../format'
import { useLeague } from '../store'
import AppIcon from './AppIcon.vue'
import RankRow from './RankRow.vue'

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
    <AppIcon v-if="race.videoId" name="play" class="video" role="img" aria-label="With video" :aria-hidden="false" />
    <span v-if="isNext" class="badge lime">Next</span>
  </RankRow>
</template>

<style scoped>
.race :deep(.position) {
  color: var(--muted);
}

.video {
  color: var(--teal);
}
</style>

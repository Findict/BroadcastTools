<script setup lang="ts">
import { ref, watch } from 'vue'
import type { Race } from '../../shared/league'
import type { Story } from '../../shared/stories'
import { getIntro } from '../../shared/text'
import { call } from '../api'
import { formatMoment } from '../articles'
import { seasonName } from '../format'
import { may, useLeague } from '../store'
import FlagDialog from './FlagDialog.vue'
import RichText from './RichText.vue'

/** The reports by drivers about a race, or those of one driver about all races. */
const props = defineProps<{ raceId?: number; driverId?: number }>()
const emit = defineEmits<{ loaded: [count: number] }>()

const league = useLeague()
const stories = ref<Story[]>([])
const flaggingId = ref<number>()

// Again when the league is loaded again, as that also happens after every change.
watch(
  [league, () => props.raceId, () => props.driverId],
  async () => {
    // Without them the page is still complete, so there is no need to tell when it goes wrong.
    stories.value = await call<Story[]>('GET', props.raceId ? `/races/${props.raceId}/stories` : `/drivers/${props.driverId}/stories`).catch(() => [])
    emit('loaded', stories.value.length)
  },
  { immediate: true },
)

const raceName = (race: Race) => `${race.title}, ${seasonName(league.value.getSeason(race.seasonId)!.season)}`
</script>

<template>
  <div v-if="stories.length > 0" class="panel">
    <details v-for="story in stories" :key="story.id">
      <summary>
        <strong>{{ raceId ? league.drivers.get(story.driverId)?.name : raceName(league.races.get(story.raceId)!) }}</strong>
        <span class="date muted small">{{ formatMoment(story.createdAt) }}</span>
        <span class="intro muted">{{ getIntro(story.text, 160) }}</span>
      </summary>
      <div class="body stack">
        <RichText :text="story.text" :level="4" />
        <p v-if="raceId"><RouterLink :to="`/drivers/${story.driverId}`">More about {{ league.drivers.get(story.driverId)?.name }}</RouterLink></p>
        <p v-else><RouterLink :to="`/races/${story.raceId}`">See the result of this race</RouterLink></p>
        <p v-if="may('writing')"><button type="button" class="button" @click="flaggingId = story.id">Flag this report</button></p>
      </div>
    </details>
    <FlagDialog v-if="flaggingId !== undefined" :id="flaggingId" @close="flaggingId = undefined" />
  </div>
</template>

<style scoped>
details + details {
  border-top: 1px solid var(--line);
}

summary {
  padding: 0.9rem 1rem;
  overflow-wrap: anywhere;
  cursor: pointer;
}

summary:hover {
  background: rgb(143 214 193 / 8%);
}

.date {
  margin-left: 0.5rem;
}

.intro {
  display: block;
}

details[open] .intro {
  display: none;
}

.body {
  padding: 0.25rem 1rem 1.25rem;
}
</style>

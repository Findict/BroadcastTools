<script setup lang="ts">
import { computed, ref, watchEffect } from 'vue'
import AppIcon from '../components/AppIcon.vue'
import FlagIcon from '../components/FlagIcon.vue'
import CalendarDialog from '../components/CalendarDialog.vue'
import RelatedArticles from '../components/RelatedArticles.vue'
import RaceStories from '../components/RaceStories.vue'
import RaceVideo from '../components/RaceVideo.vue'
import ResultRow from '../components/ResultRow.vue'
import StewardReports from '../components/StewardReports.vue'
import { formatCountdown, formatDate, formatTime, isUpcoming, plural, seasonName } from '../format'
import { setTitle } from '../router'
import { may, useLeague } from '../store'
import NotFoundPage from './NotFoundPage.vue'

const props = defineProps<{ id: number }>()

const league = useLeague()
const race = computed(() => league.value.races.get(props.id))
const view = computed(() => race.value && league.value.getSeason(race.value.seasonId))
const results = computed(() => league.value.getResults(props.id))
const hasFinalOrder = computed(() => league.value.data.finalPositions.some((f) => f.raceId === props.id))
const isAddingToCalendar = ref(false)
/** Its steward reports are on this page too. */
const subjects = computed(() => [{ type: 'race' as const, id: props.id }, ...league.value.getReports(props.id).filter((r) => !r.isDraft).map(({ id }) => ({ type: 'report' as const, id }))])
const neighbours = computed(() => {
  const races = view.value?.races ?? []
  const index = races.findIndex((r) => r.id === props.id)
  return { previous: races[index - 1], next: races[index + 1] }
})

watchEffect(() => setTitle(race.value && view.value && `${race.value.title}, ${seasonName(view.value.season)}`))
</script>

<template>
  <NotFoundPage v-if="!race || !view" />
  <div v-else class="page">
    <div class="spread">
      <div>
        <p class="crumb"><RouterLink :to="`/seasons/${view.season.id}?tab=races`">{{ view.season.title }}</RouterLink><template v-if="race.roundNumber !== null"> · Round {{ race.roundNumber }}</template></p>
        <h1 class="row"><FlagIcon :code="race.flagCode" />{{ race.title }}</h1>
        <p class="muted">{{ [race.startTime ? `${formatDate(race.startTime)}, ${formatTime(race.startTime)}` : 'No date yet', race.laps ? plural(race.laps, 'lap') : null].filter(Boolean).join(' · ') }}</p>
      </div>
      <div class="row">
        <button v-if="isUpcoming(race)" class="button" @click="isAddingToCalendar = true"><AppIcon name="calendar" />Add to calendar</button>
        <RouterLink v-if="may('results') && results.length > 0" :to="`/manage/races/${id}/order`" class="button">Final order</RouterLink>
        <RouterLink v-if="may('results')" :to="`/manage/races/${id}`" class="button">{{ results.length > 0 ? 'Edit results' : 'Enter results' }}</RouterLink>
      </div>
    </div>

    <RaceVideo v-if="race.videoId" :id="race.videoId" :title="race.title" />

    <p v-if="may('results') && league.data.ordersToCheck.includes(id)" class="panel padded">The results on track changed after the stewards made the final order. <RouterLink :to="`/manage/races/${id}/order`">Check the final order</RouterLink></p>

    <section class="panel">
      <template v-if="results.length > 0">
        <ResultRow v-for="result in results" :key="result.driverId" :result="result" />
      </template>
      <p v-if="hasFinalOrder" class="empty small">The stewards changed the order of this race.</p>
      <p v-else-if="results.length === 0" class="empty">{{ race.id === view.nextRace?.id ? `This race is still to come. ${formatCountdown(race.startTime!)}.` : 'There are no results yet.' }}</p>
    </section>

    <StewardReports v-if="results.length > 0 || league.getReports(id).length > 0" :race="race" />

    <RaceStories v-if="results.length > 0" :race="race" />

    <RelatedArticles :about="subjects" />

    <nav class="spread" aria-label="Other races">
      <RouterLink v-if="neighbours.previous" :to="`/races/${neighbours.previous.id}`" class="text-button"><AppIcon name="left" />{{ neighbours.previous.title }}</RouterLink>
      <span v-else />
      <RouterLink v-if="neighbours.next" :to="`/races/${neighbours.next.id}`" class="text-button">{{ neighbours.next.title }}<AppIcon name="right" /></RouterLink>
    </nav>

    <CalendarDialog v-if="isAddingToCalendar" :season="view.season" :race="race" @close="isAddingToCalendar = false" />
  </div>
</template>

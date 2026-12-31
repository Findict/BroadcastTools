<script setup lang="ts">
import { computed, ref, watchEffect } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { logoUrl } from '../api'
import AppIcon from '../components/AppIcon.vue'
import CalendarDialog from '../components/CalendarDialog.vue'
import NextRace from '../components/NextRace.vue'
import PageHeader from '../components/PageHeader.vue'
import RaceRow from '../components/RaceRow.vue'
import RelatedArticles from '../components/RelatedArticles.vue'
import ResultsGrid from '../components/ResultsGrid.vue'
import StandingRows from '../components/StandingRows.vue'
import { formatPeriod, isUpcoming, plural, seasonName, statusName } from '../format'
import { setTitle } from '../router'
import { may, useLeague } from '../store'
import NotFoundPage from './NotFoundPage.vue'

const props = defineProps<{ id: number }>()

const league = useLeague()
const route = useRoute()
const router = useRouter()

const view = computed(() => league.value.getSeason(props.id))
watchEffect(() => setTitle(view.value?.season.title))

const logo = computed(() => (view.value?.season.logoId ? league.value.logos.get(view.value.season.logoId) : undefined))

/** "Grand Prix Classics" of "Grand Prix Classics Season 9". */
const series = computed(() => view.value!.season.title.replace(seasonName(view.value!.season), '').trim())
const isActive = computed(() => ['running', 'upcoming'].includes(view.value!.status))
const details = computed(() => {
  const { races, status } = view.value!
  return [formatPeriod(view.value!), races.length > 0 ? plural(races.length, 'race') : null, isActive.value ? null : statusName[status]].filter(Boolean).join(' · ')
})

const isAddingToCalendar = ref(false)

const tabs = computed(() => ({
  drivers: 'Drivers',
  teams: 'Teams',
  races: 'Races',
  ...(view.value!.racesDone > 0 ? { results: 'Results' } : {}),
}))
const tab = computed(() => (String(route.query.tab) in tabs.value ? String(route.query.tab) : 'drivers'))
</script>

<template>
  <NotFoundPage v-if="!view" />
  <div v-else class="page">
    <PageHeader :title="seasonName(view.season)">
      <template v-if="logo" #picture><img :src="logoUrl(logo.version)" alt="" class="logo" /></template>
      <template #above><RouterLink to="/seasons">{{ series || 'Seasons' }}</RouterLink></template>
      <template #details>
        {{ details }}
        <span v-if="isActive" class="badge lime">{{ view.status === 'running' ? `${view.racesDone} of ${plural(view.races.length, 'race')} done` : statusName[view.status] }}</span>
      </template>
      <div class="row">
        <button v-if="view.races.some(isUpcoming)" class="button" @click="isAddingToCalendar = true"><AppIcon name="calendar" />Add to calendar</button>
        <RouterLink v-if="may('results')" :to="`/manage/seasons/${id}`" class="button">Edit season</RouterLink>
      </div>
    </PageHeader>

    <NextRace :view="view" />

    <div class="tabs" role="tablist">
      <button v-for="(text, key) in tabs" :key="key" role="tab" :aria-selected="tab === key" @click="router.replace({ query: { tab: key } })">{{ text }}</button>
    </div>

    <section class="panel rows">
      <template v-if="tab === 'races'">
        <RaceRow v-for="race in view.races" :key="race.id" :race="race" :is-next="view.nextRace?.id === race.id" />
        <p v-if="view.races.length === 0" class="empty">No races yet.</p>
      </template>
      <ResultsGrid v-else-if="tab === 'results'" :view="view" />
      <template v-else>
        <StandingRows :view="view" :type="tab === 'teams' ? 'teams' : 'drivers'" />
        <p v-if="tab === 'drivers' && view.season.droppedRaces > 0 && view.racesDone > 0" class="empty small">{{ view.season.droppedRaces === 1 ? "The worst result of each driver doesn't count." : `The ${view.season.droppedRaces} worst results of each driver don't count.` }}</p>
      </template>
    </section>

    <RelatedArticles :about="[{ type: 'season', id }]" />

    <CalendarDialog v-if="isAddingToCalendar" :season="view.season" @close="isAddingToCalendar = false" />
  </div>
</template>

<style scoped>
.logo {
  width: 4.5rem;
  height: 4.5rem;
  object-fit: contain;
}

@media (min-width: 48rem) {
  .logo {
    width: 7rem;
    height: 7rem;
  }
}
</style>

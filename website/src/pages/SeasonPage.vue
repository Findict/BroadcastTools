<script setup lang="ts">
import { computed, ref, watchEffect } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { logoUrl } from '../api'
import AppIcon from '../components/AppIcon.vue'
import CalendarDialog from '../components/CalendarDialog.vue'
import NextRace from '../components/NextRace.vue'
import RaceRow from '../components/RaceRow.vue'
import RelatedArticles from '../components/RelatedArticles.vue'
import ResultsGrid from '../components/ResultsGrid.vue'
import StandingRows from '../components/StandingRows.vue'
import { formatPeriod, isUpcoming, plural, statusName } from '../format'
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
    <div class="spread">
      <img v-if="logo" :src="logoUrl(logo.version)" alt="" class="logo" />
      <div class="title">
        <h1>{{ view.season.title }}</h1>
        <p class="muted">
          {{ formatPeriod(view) }} · {{ view.status === 'running' ? `${view.racesDone} of ${plural(view.races.length, 'race')} done` : statusName[view.status] }}
          <template v-if="view.season.droppedRaces > 0"> · {{ view.season.droppedRaces === 1 ? 'the worst result' : `the ${view.season.droppedRaces} worst results` }} of each driver doesn't count</template>
        </p>
      </div>
      <div class="row">
        <button v-if="view.races.some(isUpcoming)" class="button" @click="isAddingToCalendar = true"><AppIcon name="calendar" />Add to calendar</button>
        <RouterLink v-if="may('results')" :to="`/manage/seasons/${id}`" class="button">Edit season</RouterLink>
      </div>
    </div>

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
      <StandingRows v-else :view="view" :type="tab === 'teams' ? 'teams' : 'drivers'" />
    </section>

    <RelatedArticles :about="[{ type: 'season', id }]" />

    <CalendarDialog v-if="isAddingToCalendar" :season="view.season" @close="isAddingToCalendar = false" />
  </div>
</template>

<style scoped>
.logo {
  flex: none;
  width: 4rem;
  height: 4rem;
  object-fit: contain;
}

.row:empty {
  display: none;
}

.title {
  flex: 1 1 14rem;
}
</style>

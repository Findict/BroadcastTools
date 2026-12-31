<script setup lang="ts">
import { computed } from 'vue'
import { articles } from '../articles'
import ArticleList from '../components/ArticleList.vue'
import FlagIcon from '../components/FlagIcon.vue'
import MyDriver from '../components/MyDriver.vue'
import NextRace from '../components/NextRace.vue'
import ResultRow from '../components/ResultRow.vue'
import StandingRows from '../components/StandingRows.vue'
import { formatDate, seasonName } from '../format'
import { me, useLeague } from '../store'

const league = useLeague()

/** The season with the latest race. That can be the previous one, as long as the new one hasn't started. */
const latestRace = computed(() =>
  league.value.data.races
    .filter((r) => r.startTime !== null && league.value.getResults(r.id).length > 0)
    .reduce<(typeof league.value.data.races)[number] | null>((latest, r) => (latest === null || r.startTime! > latest.startTime! ? r : latest), null),
)
const season = computed(() => latestRace.value && league.value.getSeason(latestRace.value.seasonId))
const results = computed(() => (latestRace.value ? league.value.getResults(latestRace.value.id) : []))
const fastest = computed(() => results.value.find((r) => r.fastestLap && r.position > 5))

const upcoming = computed(() =>
  league.value.seasons.filter((s) => s.nextRace).reduce<(typeof league.value.seasons)[number] | null>((first, s) => (first === null || s.nextRace!.startTime! < first.nextRace!.startTime! ? s : first), null),
)
</script>

<template>
  <div class="page">
    <MyDriver v-if="me" />
    <h1 v-else class="hidden">SSR Grand Prix Classics</h1>

    <NextRace v-if="upcoming" :view="upcoming" />

    <section v-if="articles && articles.length > 0" class="stack">
      <div class="spread">
        <h2>Latest articles</h2>
        <RouterLink v-if="articles.length > 3" to="/articles" class="text-button">All articles</RouterLink>
      </div>
      <ArticleList :articles="articles.slice(0, 3)" />
    </section>

    <div v-if="latestRace && season" class="columns home">
      <section class="panel">
        <div class="spread">
          <div>
            <p class="label">Latest race · {{ seasonName(season.season) }}</p>
            <h2 class="row"><FlagIcon :code="latestRace.flagCode" />{{ latestRace.title }}</h2>
            <p class="muted small">{{ formatDate(latestRace.startTime!) }}</p>
          </div>
          <RouterLink :to="`/races/${latestRace.id}`" class="text-button">Full result</RouterLink>
        </div>
        <ResultRow v-for="result in results.slice(0, 5)" :key="result.driverId" :result="result" />
        <ResultRow v-if="fastest" :result="fastest" />
      </section>

      <section class="panel">
        <div class="spread">
          <div>
            <p class="label">{{ season.status === 'finished' ? 'Final standings' : 'Standings' }} · {{ seasonName(season.season) }}</p>
            <h2>Drivers</h2>
          </div>
          <RouterLink :to="`/seasons/${season.season.id}`" class="text-button">Whole season</RouterLink>
        </div>
        <StandingRows :view="season" type="drivers" :max="12" />
      </section>

      <section class="panel">
        <div class="spread">
          <div>
            <p class="label">{{ season.status === 'finished' ? 'Final standings' : 'Standings' }} · {{ seasonName(season.season) }}</p>
            <h2>Constructors</h2>
          </div>
          <RouterLink :to="`/seasons/${season.season.id}?tab=teams`" class="text-button">All teams</RouterLink>
        </div>
        <StandingRows :view="season" type="teams" :max="5" />
      </section>
    </div>
    <p v-else class="panel empty">There are no race results yet.</p>
  </div>
</template>

<style scoped>
/* The drivers on the right, next to the race and the teams. */
@media (min-width: 56rem) {
  .home > :nth-child(2) {
    grid-row: span 2;
  }
}
</style>

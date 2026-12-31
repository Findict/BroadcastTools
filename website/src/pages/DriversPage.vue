<script setup lang="ts">
import { computed, ref } from 'vue'
import AppIcon from '../components/AppIcon.vue'
import DriverDialog from '../components/DriverDialog.vue'
import DriverTabs from '../components/DriverTabs.vue'
import RankRow from '../components/RankRow.vue'
import { plural } from '../format'
import { may, me, useLeague } from '../store'

const league = useLeague()
const search = ref('')
const order = ref<'name' | 'races' | 'wins' | 'points'>('name')
const isAdding = ref(false)

const normalize = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

const careers = computed(() => {
  const wanted = normalize(search.value.trim())
  const found = league.value.data.drivers
    .filter((d) => normalize(`${d.name} ${d.nickname ?? ''}`).includes(wanted))
    .map((d) => league.value.getCareer(d.id)!)

  if (order.value === 'races') found.sort((a, b) => b.results.length - a.results.length)
  if (order.value === 'wins') found.sort((a, b) => b.titles - a.titles || b.wins - a.wins || b.podiums - a.podiums)
  if (order.value === 'points') found.sort((a, b) => b.points - a.points)
  return found
})
</script>

<template>
  <div class="page">
    <div class="spread">
      <h1>Drivers</h1>
      <button v-if="may('results')" class="button" @click="isAdding = true"><AppIcon name="plus" />New driver</button>
    </div>
    <DriverTabs />

    <div class="filters">
      <label class="field"><span>Search</span><input v-model="search" type="search" class="input" placeholder="Name or nickname" autocomplete="off" /></label>
      <label class="field">
        <span>Sort by</span>
        <select v-model="order" class="input">
          <option value="name">Name</option>
          <option value="wins">Titles and wins</option>
          <option value="points">Points</option>
          <option value="races">Races</option>
        </select>
      </label>
    </div>

    <section class="panel rows">
      <RankRow
        v-for="career in careers"
        :key="career.driver.id"
        :name="career.driver.name"
        :flag-code="career.driver.flagCode"
        :sub="[career.driver.nickname && `“${career.driver.nickname}”`, plural(career.results.length, 'race'), career.wins > 0 ? plural(career.wins, 'win') : career.podiums > 0 ? plural(career.podiums, 'podium') : null].filter(Boolean).join(' · ')"
        :value="order === 'points' ? career.points : undefined"
        value-label="pts"
        :to="`/drivers/${career.driver.id}`"
        :is-mine="me?.claim?.driverId === career.driver.id"
      >
        <span v-if="career.titles > 0" class="badge gold">{{ plural(career.titles, 'title') }}</span>
      </RankRow>
      <p v-if="careers.length === 0" class="empty">No driver with that name.</p>
    </section>

    <DriverDialog v-if="isAdding" :driver="null" @close="isAdding = false" />
  </div>
</template>

<style scoped>
.filters {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 11rem);
  gap: 0.75rem;
}
</style>

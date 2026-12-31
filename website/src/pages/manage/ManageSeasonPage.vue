<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { Driver, Race, Team } from '../../../shared/league'
import AppIcon from '../../components/AppIcon.vue'
import DriverDialog from '../../components/DriverDialog.vue'
import DriverPicker from '../../components/DriverPicker.vue'
import EntryDialog from '../../components/EntryDialog.vue'
import RaceDialog from '../../components/RaceDialog.vue'
import RankRow from '../../components/RankRow.vue'
import SeasonDialog from '../../components/SeasonDialog.vue'
import TeamDialog from '../../components/TeamDialog.vue'
import { formatDate, plural } from '../../format'
import { useLeague } from '../../store'
import NotFoundPage from '../NotFoundPage.vue'

const props = defineProps<{ id: number }>()

const league = useLeague()
const route = useRoute()
const router = useRouter()
const view = computed(() => league.value.getSeason(props.id))

const tabs = { races: 'Races', teams: 'Teams', drivers: 'Drivers' }
const tab = computed(() => (String(route.query.tab) in tabs ? String(route.query.tab) : 'races'))

// What is being edited. Null means a new one, undefined means nothing.
const isEditingSeason = ref(false)
const race = ref<Race | null>()
const team = ref<Team | null>()
const entry = ref<Driver>()
const isAddingDriver = ref(false)
const newDriverId = ref<number>()

/** A new driver goes straight on to their number and team in this season. */
function onDriverDialogClosed() {
  isAddingDriver.value = false
  if (newDriverId.value !== undefined) entry.value = league.value.drivers.get(newDriverId.value)
  newDriverId.value = undefined
}

const entries = computed(() => [...view.value!.drivers].sort((a, b) => Number(a.team === null) - Number(b.team === null) || (a.team?.name ?? '').localeCompare(b.team?.name ?? '') || a.driver.name.localeCompare(b.driver.name)))
const teams = computed(() => [...view.value!.teams].sort((a, b) => a.team.name.localeCompare(b.team.name)))
</script>

<template>
  <NotFoundPage v-if="!view" />
  <div v-else class="page">
    <div class="spread">
      <div>
        <p class="crumb"><RouterLink to="/manage">Manage</RouterLink></p>
        <h1>{{ view.season.title }}</h1>
      </div>
      <div class="row">
        <button class="button" @click="isEditingSeason = true">Title, logo and rules</button>
        <RouterLink :to="`/seasons/${id}`" class="button">View season</RouterLink>
      </div>
    </div>

    <div class="tabs" role="tablist">
      <button v-for="(text, key) in tabs" :key="key" role="tab" :aria-selected="tab === key" @click="router.replace({ query: { tab: key } })">{{ text }}</button>
    </div>

    <section v-if="tab === 'races'" class="panel">
      <div class="spread">
        <h2>{{ plural(view.races.length, 'race') }}</h2>
        <button class="button" @click="race = null"><AppIcon name="plus" />New race</button>
      </div>
      <RankRow v-for="r in view.races" :key="r.id" :position="r.roundNumber ?? '–'" :name="r.title" :flag-code="r.flagCode" :sub="r.startTime ? formatDate(r.startTime) : 'No date yet'">
        <template #actions>
          <button class="button" @click="race = r">Edit</button>
          <RouterLink :to="`/manage/races/${r.id}`" class="button">Results</RouterLink>
        </template>
      </RankRow>
    </section>

    <section v-else-if="tab === 'teams'" class="panel">
      <div class="spread">
        <h2>{{ plural(teams.length, 'team') }}</h2>
        <button class="button" @click="team = null"><AppIcon name="plus" />New team</button>
      </div>
      <RankRow v-for="t in teams" :key="t.team.id" :team="t.team" :name="t.team.name" :flag-code="t.team.flagCode" :sub="t.drivers.map((d) => d.name).join(', ') || 'No drivers yet'">
        <template #actions><button class="button" @click="team = t.team">Edit</button></template>
      </RankRow>
    </section>

    <section v-else class="panel">
      <div class="spread">
        <h2>{{ plural(entries.length, 'driver') }}</h2>
        <button class="button" @click="isAddingDriver = true"><AppIcon name="plus" />Someone new</button>
      </div>
      <div class="padded">
        <DriverPicker label="Add a driver to this season" button="Add" :exclude="entries.map((e) => e.driver.id)" @pick="(d) => (entry = d)" />
      </div>
      <RankRow
        v-for="e in entries"
        :key="e.driver.id"
        :team="e.team"
        :name="e.driver.name"
        :flag-code="e.driver.flagCode"
        :sub="[e.entry.driverNumber === null ? null : `#${e.entry.driverNumber}`, e.team?.name ?? 'Reserve driver'].filter(Boolean).join(' · ')"
      >
        <template #actions><button class="button" @click="entry = e.driver">Edit</button></template>
      </RankRow>
    </section>

    <SeasonDialog v-if="isEditingSeason" :season="view.season" @close="isEditingSeason = false" />
    <RaceDialog v-if="race !== undefined" :view="view" :race="race" @close="race = undefined" />
    <TeamDialog v-if="team !== undefined" :season-id="id" :team="team" @close="team = undefined" />
    <DriverDialog v-if="isAddingDriver" :driver="null" @added="(added) => (newDriverId = added)" @close="onDriverDialogClosed" />
    <EntryDialog v-if="entry" :key="entry.id" :view="view" :driver="entry" @close="entry = undefined" />
  </div>
</template>

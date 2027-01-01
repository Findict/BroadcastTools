<script setup lang="ts">
import { computed, ref } from 'vue'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import type { ResultStatus } from '../../../shared/league'
import { call } from '../../api'
import AppIcon from '../../components/AppIcon.vue'
import FlagIcon from '../../components/FlagIcon.vue'
import { byPosition } from '../../../shared/finalOrder'
import { seasonName } from '../../format'
import { sendMessages } from '../../messages'
import { save, useLeague } from '../../store'
import NotFoundPage from '../NotFoundPage.vue'

interface Row {
  driverId: number
  teamId: number | null
  position: number
  status: ResultStatus
  fastestLap: boolean
}

const props = defineProps<{ id: number }>()

const league = useLeague()
const router = useRouter()

const race = computed(() => league.value.races.get(props.id))
const view = computed(() => race.value && league.value.getSeason(race.value.seasonId))

/** In the order on track, so not the one of the stewards. */
const rows = ref<Row[]>(league.value.getResults(props.id).map(({ driverId, teamId, trackPosition, status, fastestLap }) => ({ driverId, teamId, position: trackPosition, status, fastestLap })).sort(byPosition))
const hasFinalOrder = computed(() => league.value.data.finalPositions.some((f) => f.raceId === props.id))
const saved = ref(JSON.stringify(rows.value))
const isChanged = computed(() => JSON.stringify(rows.value) !== saved.value)
const isBusy = ref(false)

const missing = computed(() =>
  (view.value?.drivers ?? []).filter((d) => !rows.value.some((r) => r.driverId === d.driver.id)).sort((a, b) => Number(a.team === null) - Number(b.team === null) || a.driver.name.localeCompare(b.driver.name)),
)

function add(driverId: number, teamId: number | null) {
  rows.value.push({ driverId, teamId, position: (rows.value.at(-1)?.position ?? 0) + 1, status: 'finished', fastestLap: false })
}

/** The positions stay where they are, only the drivers move. Some old races have an unknown position in between. */
function move(from: number, to: number) {
  const positions = rows.value.map((r) => r.position)
  rows.value.splice(to, 0, ...rows.value.splice(from, 1))
  rows.value.forEach((row, index) => (row.position = positions[index]))
}

function moveTo(from: number, input: HTMLInputElement) {
  const wanted = Number(input.value)
  const index = rows.value.findIndex((r) => r.position >= wanted)
  if (Number.isInteger(wanted) && wanted > 0) move(from, index < 0 ? rows.value.length - 1 : index)
  input.value = String(rows.value[from].position)
}

function remove(index: number) {
  rows.value.splice(index, 1)
  for (const row of rows.value.slice(index)) row.position--
}

const setFastestLap = (row: Row, isFastest: boolean) => rows.value.forEach((r) => (r.fastestLap = r === row && isFastest))

async function submit() {
  isBusy.value = true
  const isDone = await save(() => call('PUT', `/races/${props.id}/results`, { results: rows.value }), 'Results saved')
  isBusy.value = false
  if (!isDone) return
  void sendMessages()
  saved.value = JSON.stringify(rows.value)
  await router.push(`/races/${props.id}`)
}

onBeforeRouteLeave(() => !isChanged.value || confirm('Your changes are not saved. Leave anyway?'))
</script>

<template>
  <NotFoundPage v-if="!race || !view" />
  <div v-else class="page">
    <div>
      <p class="crumb"><RouterLink :to="`/manage/seasons/${view.season.id}`">{{ seasonName(view.season) }}</RouterLink></p>
      <h1 class="row"><FlagIcon :code="race.flagCode" />{{ race.title }}</h1>
      <p class="muted">Add the drivers in the order in which they finished.</p>
    </div>

    <p v-if="hasFinalOrder" class="panel padded">This is the order on track. The stewards made <RouterLink :to="`/manage/races/${id}/order`">another final order</RouterLink>, which has to be checked after you change something here.</p>

    <section class="panel">
      <ol>
        <li v-for="(row, index) in rows" :key="row.driverId">
          <label class="position"><span class="hidden">Position of {{ league.drivers.get(row.driverId)?.name }}</span><input class="input" type="number" inputmode="numeric" min="1" :value="row.position" @change="moveTo(index, $event.target as HTMLInputElement)" /></label>
          <strong class="name"><FlagIcon :code="league.drivers.get(row.driverId)?.flagCode ?? null" />{{ league.drivers.get(row.driverId)?.name }}</strong>
          <span class="move">
            <button class="button square" aria-label="Up" :disabled="index === 0" @click="move(index, index - 1)"><AppIcon name="up" /></button>
            <button class="button square" aria-label="Down" :disabled="index === rows.length - 1" @click="move(index, index + 1)"><AppIcon name="down" /></button>
          </span>
          <span class="options">
            <select v-model="row.teamId" class="input" aria-label="Team">
              <option :value="null">Reserve driver, no team</option>
              <option v-for="t in view.teams" :key="t.team.id" :value="t.team.id">{{ t.team.name }}</option>
            </select>
            <label class="check"><input type="checkbox" :checked="row.fastestLap" @change="setFastestLap(row, ($event.target as HTMLInputElement).checked)" />Fastest lap</label>
            <label class="check"><input type="checkbox" :checked="row.status === 'dnf'" @change="row.status = ($event.target as HTMLInputElement).checked ? 'dnf' : 'finished'" />DNF</label>
            <button class="button square" :aria-label="`Remove ${league.drivers.get(row.driverId)?.name}`" @click="remove(index)"><AppIcon name="close" /></button>
          </span>
        </li>
      </ol>
      <p v-if="rows.length === 0" class="empty">Nobody yet. Tap the winner below, then number two, and so on.</p>
    </section>

    <section v-if="missing.length > 0" class="stack">
      <h2>Not in the results</h2>
      <div class="row">
        <button v-for="d in missing" :key="d.driver.id" class="button" @click="add(d.driver.id, d.entry.teamId)"><AppIcon name="plus" />{{ d.driver.name }}</button>
      </div>
      <p class="muted small">Is someone missing? <RouterLink :to="`/manage/seasons/${view.season.id}?tab=drivers`">Add them to the season</RouterLink> first.</p>
    </section>

    <div class="save spread">
      <span class="muted">{{ isChanged ? 'Not saved yet' : '' }}</span>
      <button class="button primary" :disabled="!isChanged || isBusy" @click="submit">Save results</button>
    </div>
  </div>
</template>

<style scoped>
ol {
  margin: 0;
  padding: 0;
  list-style: none;
}

li {
  display: grid;
  grid-template-columns: 3.6rem minmax(0, 1fr) auto;
  gap: 0.5rem 0.75rem;
  align-items: center;
  padding: 0.7rem 0.75rem;
}

li + li {
  border-top: 1px solid var(--line);
}

.position > .input {
  padding: 0.4rem;
  font: italic 800 1.4rem/1 var(--heavy);
  text-align: center;
  appearance: textfield;
}

.name {
  display: flex;
  gap: 0.5rem;
  align-items: center;
}

.move {
  display: flex;
  gap: 0.35rem;
}

.options {
  display: flex;
  flex-wrap: wrap;
  grid-column: 1 / -1;
  gap: 0.35rem 1rem;
  align-items: center;
}

.options > .input {
  flex: 1 1 100%;
}

.options > .button {
  margin-left: auto;
}

.save {
  position: sticky;
  bottom: calc(4.4rem + env(safe-area-inset-bottom));
  padding: 0.75rem 1rem;
  background: var(--panel-solid);
  border: 1px solid var(--line);
  border-radius: var(--radius);
}

@media (min-width: 48rem) {
  li {
    grid-template-columns: 3.6rem minmax(0, 1fr) auto auto;
  }

  .move {
    order: 4;
  }

  .options {
    flex-wrap: nowrap;
    grid-column: auto;
  }

  .options > .input {
    flex: 0 0 14rem;
  }

  .options > .button {
    margin: 0;
  }

  .save {
    bottom: 1rem;
  }
}
</style>

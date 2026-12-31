<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { call } from '../api'
import { seasonName } from '../format'
import { useLeague } from '../store'
import FormDialog from './FormDialog.vue'

/** Puts drivers under investigation. The rest of the report can follow later. */
const props = defineProps<{ raceId?: number }>()
const emit = defineEmits<{ close: []; added: [id: number] }>()

const league = useLeague()

/** Per season, the latest race with results first, as that is most likely the one. */
const seasons = computed(() =>
  league.value.seasons.map((view) => ({ view, races: view.races.filter((r) => league.value.getResults(r.id).length > 0).reverse() })).filter((s) => s.races.length > 0),
)
const latest = computed(() => seasons.value.flatMap((s) => s.races).reduce((a, b) => ((b.startTime ?? '') > (a.startTime ?? '') ? b : a)))
const raceId = ref(props.raceId ?? latest.value.id)
const chosen = ref<number[]>([])
watch(raceId, () => (chosen.value = []))

/** In the order of the result, or everyone of the season when there is none yet. */
const drivers = computed(() => {
  const results = league.value.getResults(raceId.value)
  if (results.length > 0) return results.map((r) => league.value.drivers.get(r.driverId)!)
  return league.value.getSeason(league.value.races.get(raceId.value)!.seasonId)!.drivers.map((d) => d.driver)
})

async function submit() {
  if (chosen.value.length === 0) throw new Error('Choose at least one driver.')
  emit('added', (await call<{ id: number }>('POST', `/races/${raceId.value}/reports`, { drivers: chosen.value.map((driverId) => ({ driverId })) })).id)
}
</script>

<template>
  <FormDialog title="Start an investigation" :submit="submit" @close="emit('close')">
    <p class="muted">These drivers are shown as "Under investigation" right away. You can fill in the report later.</p>
    <label v-if="props.raceId === undefined" class="field">
      <span>Race</span>
      <select v-model="raceId" class="input">
        <optgroup v-for="s in seasons" :key="s.view.season.id" :label="seasonName(s.view.season)">
          <option v-for="race in s.races" :key="race.id" :value="race.id">{{ race.title }}</option>
        </optgroup>
      </select>
    </label>
    <fieldset>
      <legend class="hidden">Drivers</legend>
      <label v-for="driver in drivers" :key="driver.id" class="check"><input v-model="chosen" type="checkbox" :value="driver.id" />{{ driver.name }}</label>
    </fieldset>
  </FormDialog>
</template>

<style scoped>
fieldset {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(12rem, 100%), 1fr));
  margin: 0;
  padding: 0;
  border: 0;
}
</style>

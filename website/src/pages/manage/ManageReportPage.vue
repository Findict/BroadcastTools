<script setup lang="ts">
import { computed, ref } from 'vue'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import type { Report } from '../../../shared/league'
import { videoUrl } from '../../../shared/video'
import { call } from '../../api'
import AppIcon from '../../components/AppIcon.vue'
import { seasonName } from '../../format'
import { save, useLeague } from '../../store'

/** The whole report of an incident, from the investigation up to the verdict. */
const props = defineProps<{ id: number }>()

const league = useLeague()
const router = useRouter()

const report = ref<Report>()
const error = ref<string>()
const form = ref({ drivers: [] as { driverId: number; penalty: string; dropped: number | '' }[], video: '', description: '', verdict: '' })
const saved = ref('')
const isChanged = computed(() => report.value !== undefined && JSON.stringify(form.value) !== saved.value)
const isBusy = ref(false)
const isDeleting = ref(false)

async function load() {
  try {
    const found = await call<Report>('GET', `/reports/${props.id}`)
    form.value = {
      drivers: found.drivers.map((d) => ({ driverId: d.driverId, penalty: d.penalty ?? '', dropped: d.dropped })),
      video: found.videoId ? videoUrl(found.videoId) : '',
      description: found.description ?? '',
      verdict: found.verdict ?? '',
    }
    saved.value = JSON.stringify(form.value)
    report.value = found
  } catch (e) {
    error.value = (e as Error).message
  }
}
void load()

const race = computed(() => (report.value ? league.value.races.get(report.value.raceId) : undefined))
const season = computed(() => race.value && league.value.getSeason(race.value.seasonId))
const isPublished = computed(() => report.value !== undefined && report.value.publishedAt !== null)
const driverName = (id: number) => league.value.drivers.get(id)?.name

/** Who can still be added: first those in the result, in that order. */
const others = computed(() => {
  if (!race.value || !season.value) return []
  const all = new Set([...league.value.getResults(race.value.id).map((r) => r.driverId), ...season.value.drivers.map((d) => d.driver.id)])
  return [...all].filter((id) => !form.value.drivers.some((d) => d.driverId === id))
})

function add(select: HTMLSelectElement) {
  form.value.drivers.push({ driverId: Number(select.value), penalty: '', dropped: 0 })
  select.value = ''
}

async function submit(publish: boolean) {
  isBusy.value = true
  const body = { ...form.value, drivers: form.value.drivers.map((d) => ({ ...d, dropped: d.dropped || 0 })), isPublished: publish }
  const message = publish === isPublished.value ? 'Report saved' : publish ? 'Everyone can read this report now' : 'This report is a draft again'
  const isDone = await save(() => call('PUT', `/reports/${props.id}`, body), message)
  isBusy.value = false
  if (!isDone) return
  saved.value = JSON.stringify(form.value)
  await router.push(`/races/${report.value!.raceId}${publish ? `#report-${props.id}` : ''}`)
}

async function remove() {
  isBusy.value = true
  const isDone = await save(() => call('DELETE', `/reports/${props.id}`), 'Report deleted')
  isBusy.value = false
  if (!isDone) return
  saved.value = JSON.stringify(form.value)
  await router.push(`/races/${report.value!.raceId}`)
}

onBeforeRouteLeave(() => !isChanged.value || confirm('Your changes are not saved. Leave anyway?'))
</script>

<template>
  <p v-if="error" class="panel empty">{{ error }}</p>
  <p v-else-if="!report || !race || !season" class="muted" role="status">Loading…</p>
  <form v-else class="page" @submit.prevent="submit(isPublished)">
    <div>
      <p class="crumb"><RouterLink :to="`/races/${race.id}`">{{ race.title }}, {{ seasonName(season.season) }}</RouterLink></p>
      <h1>Steward report</h1>
      <p class="muted">{{ isPublished ? 'Everyone can read this report.' : 'A draft. Until you publish it, visitors only see that these drivers are under investigation.' }}</p>
    </div>

    <section class="panel">
      <h2>Drivers</h2>
      <div v-for="(driver, index) in form.drivers" :key="driver.driverId" class="driver">
        <strong>{{ driverName(driver.driverId) }}</strong>
        <label class="field penalty"><span>Penalty</span><input v-model="driver.penalty" class="input" maxlength="32" placeholder="None" autocomplete="off" /></label>
        <label class="field dropped"><span>Positions dropped</span><input v-model.number="driver.dropped" class="input" type="number" inputmode="numeric" min="0" max="99" /></label>
        <button type="button" class="button square" :aria-label="`Remove ${driverName(driver.driverId)}`" @click="form.drivers.splice(index, 1)"><AppIcon name="close" /></button>
      </div>
      <div class="padded">
        <select class="input" aria-label="Add a driver" @change="add($event.target as HTMLSelectElement)">
          <option value="">Add a driver…</option>
          <option v-for="driverId in others" :key="driverId" :value="driverId">{{ driverName(driverId) }}</option>
        </select>
      </div>
    </section>

    <section class="panel padded stack">
      <label class="field"><span>Video of the incident</span><input v-model="form.video" class="input" inputmode="url" maxlength="300" placeholder="Link to YouTube" autocomplete="off" /></label>
      <label class="field"><span>What happened</span><textarea v-model="form.description" class="input" rows="5" maxlength="5000" /></label>
      <label class="field"><span>Verdict</span><textarea v-model="form.verdict" class="input" rows="4" maxlength="5000" /></label>
    </section>

    <div v-if="isDeleting" class="panel padded stack">
      <p>Delete this report? This can't be undone.</p>
      <div class="row">
        <button type="button" class="button danger" :disabled="isBusy" @click="remove">Yes, delete</button>
        <button type="button" class="button" @click="isDeleting = false">No</button>
      </div>
    </div>
    <div v-else class="spread">
      <button v-if="isPublished" type="button" class="button danger" :disabled="isBusy" @click="submit(false)">Unpublish</button>
      <button v-else type="button" class="button danger" :disabled="isBusy" @click="isDeleting = true">Delete</button>
      <div class="row">
        <button class="button" :class="{ primary: isPublished }" :disabled="isBusy || !isChanged">{{ isPublished ? 'Save' : 'Save draft' }}</button>
        <button v-if="!isPublished" type="button" class="button primary" :disabled="isBusy" @click="submit(true)">Publish</button>
      </div>
    </div>
  </form>
</template>

<style scoped>
.driver {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 7.5rem auto;
  gap: 0.5rem 0.75rem;
  align-items: end;
  padding: 0.8rem 1rem;
  border-top: 1px solid var(--line);
}

.driver > strong {
  grid-column: 1 / -1;
}

.padded > select {
  max-width: 20rem;
}

@media (min-width: 48rem) {
  .driver {
    grid-template-columns: minmax(0, 1fr) 20rem 9rem auto;
  }

  .driver > strong {
    grid-column: auto;
    align-self: center;
  }
}
</style>

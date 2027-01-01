<script setup lang="ts">
import { computed, ref } from 'vue'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import { suggestOrder, type OrderChange, type Place } from '../../../shared/finalOrder'
import type { Report } from '../../../shared/league'
import { videoUrl } from '../../../shared/video'
import { call } from '../../api'
import AddDriversDialog from '../../components/AddDriversDialog.vue'
import AppIcon from '../../components/AppIcon.vue'
import OrderEditor from '../../components/OrderEditor.vue'
import { seasonName } from '../../format'
import { sendMessages } from '../../messages'
import { savePreview } from '../../preview'
import { loadLeague, save, showMessage, useLeague } from '../../store'

/** The whole report of an incident, from the investigation up to the verdict. */
const props = defineProps<{ id: number }>()

const league = useLeague()
const router = useRouter()

const report = ref<Report>()
const error = ref<string>()
interface Involved {
  driverId: number
  penalty: string
  /** Empty while someone is typing. */
  dropped: number | ''
  isDisqualified: boolean
}

const form = ref({ drivers: [] as Involved[], video: '', description: '', verdict: '' })
const saved = ref('')
const isChanged = computed(() => report.value !== undefined && JSON.stringify(form.value) !== saved.value)
const isBusy = ref(false)
const isDeleting = ref(false)

async function load() {
  try {
    const found = await call<Report>('GET', `/reports/${props.id}`)
    form.value = {
      drivers: found.drivers.map((d) => ({ driverId: d.driverId, penalty: d.penalty ?? '', dropped: d.dropped, isDisqualified: d.isDisqualified })),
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

const isAdding = ref(false)

function add(ids: number[]) {
  form.value.drivers.push(...ids.map((driverId) => ({ driverId, penalty: '', dropped: 0, isDisqualified: false })))
  isAdding.value = false
}

type Action = 'save' | 'publish' | 'unpublish' | 'delete'

/** The order of the race, to be checked before anything happens to a report that everyone can read. */
const check = ref<{ action: Action; seen: Place[]; order: Place[] }>()

function start(action: Action) {
  const isPublic = isPublished.value || action === 'publish'
  if (!isPublic) return action === 'delete' ? remove() : submit(false)
  if (['save', 'publish'].includes(action) && (!form.value.description.trim() || !form.value.verdict.trim())) {
    return showMessage('Fill in what happened and the verdict first.', true)
  }
  if (form.value.drivers.length === 0) return showMessage('Choose at least one driver.', true)

  const current = league.value.getResults(report.value!.raceId)
  if (current.length === 0) return finish(action)

  // What this report already did before is undone first, so it doesn't count again.
  const changes = new Map<number, OrderChange>()
  const getChange = (driverId: number) => changes.get(driverId) ?? changes.set(driverId, { dropped: 0 }).get(driverId)!
  for (const d of isPublished.value ? report.value!.drivers : []) {
    getChange(d.driverId).dropped -= d.dropped
    if (d.isDisqualified) getChange(d.driverId).isDisqualified = false
  }
  for (const d of action === 'save' || action === 'publish' ? form.value.drivers : []) {
    if (d.isDisqualified) getChange(d.driverId).isDisqualified = true
    else getChange(d.driverId).dropped += d.dropped || 0
  }
  check.value = { action, seen: current.map(({ driverId, isDisqualified }) => ({ driverId, isDisqualified })), order: suggestOrder(current, changes) }
  scrollTo({ top: 0 })
}

async function finish(action: Action) {
  // Deleting something that everyone can read is unpublishing it first, which also saves the order.
  if (!(await submit(action === 'save' || action === 'publish', action === 'delete'))) {
    // Most likely someone else changed the order, so it has to be looked at again.
    await loadLeague()
    check.value = undefined
  } else if (action === 'delete') {
    await remove()
  }
}

const confirmText: Record<Action, string> = { save: 'Save the report', publish: 'Publish the report', unpublish: 'Unpublish the report', delete: 'Delete the report' }

async function submit(publish: boolean, stay = false) {
  isBusy.value = true
  const { order, seen } = check.value ?? {}
  const body = { ...form.value, drivers: form.value.drivers.map((d) => ({ ...d, dropped: d.dropped || 0 })), isPublished: publish, order, seen }
  const message = publish === isPublished.value ? 'Report saved' : publish ? 'Everyone can read this report now' : 'This report is a draft again'
  const isDone = await save(() => call('PUT', `/reports/${props.id}`, body), message)
  // Before the page with its link opens, so the picture is there when someone shares it.
  if (isDone && publish) await savePicture()
  isBusy.value = false
  if (!isDone) return false
  void sendMessages()
  saved.value = JSON.stringify(form.value)
  if (stay) return true
  await router.push(`/races/${report.value!.raceId}${publish ? `#report-${props.id}` : ''}`)
  return true
}

async function savePicture() {
  // As everyone sees it now.
  const summary = league.value.data.reports.find((r) => r.id === props.id)
  if (summary && race.value && season.value) await savePreview(`/reports/${props.id}`, { type: 'report', view: season.value, race: race.value, report: summary })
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
  <div v-else-if="check" class="page">
    <div>
      <p class="crumb"><button type="button" class="back" @click="check = undefined">Back to the report</button></p>
      <h1>Final order</h1>
      <p class="muted">{{ race.title }}, {{ seasonName(season.season) }}. This is a suggestion, with the penalties of this report. Change it however you like: it counts as soon as you confirm.</p>
    </div>
    <OrderEditor v-model="check.order" :race-id="race.id" />
    <div class="spread">
      <button type="button" class="button" @click="check = undefined">Back</button>
      <button type="button" class="button" :class="check.action === 'save' || check.action === 'publish' ? 'primary' : 'danger'" :disabled="isBusy" @click="finish(check.action)">{{ confirmText[check.action] }}</button>
    </div>
  </div>
  <form v-else class="page" @submit.prevent="start('save')">
    <div>
      <p class="crumb"><RouterLink :to="`/races/${race.id}`">{{ race.title }}, {{ seasonName(season.season) }}</RouterLink></p>
      <h1>Steward report</h1>
      <p class="muted">{{ isPublished ? 'Everyone can read this report.' : 'A draft. Until you publish it, visitors only see that these drivers are under investigation.' }}</p>
    </div>

    <section class="panel">
      <h2>Drivers</h2>
      <div v-for="(driver, index) in form.drivers" :key="driver.driverId" class="driver">
        <strong>{{ driverName(driver.driverId) }}</strong>
        <label class="field penalty"><span>Penalty</span><input v-model="driver.penalty" class="input" maxlength="32" :placeholder="driver.isDisqualified ? 'Disqualified' : 'None'" autocomplete="off" /></label>
        <label class="field dropped"><span>Positions dropped</span><input v-model.number="driver.dropped" class="input" type="number" inputmode="numeric" min="0" max="99" :disabled="driver.isDisqualified" /></label>
        <label class="check"><input v-model="driver.isDisqualified" type="checkbox" />Disqualify</label>
        <button type="button" class="button square" :aria-label="`Remove ${driverName(driver.driverId)}`" @click="form.drivers.splice(index, 1)"><AppIcon name="close" /></button>
      </div>
      <p class="padded"><button type="button" class="button" @click="isAdding = true"><AppIcon name="plus" />Add drivers</button></p>
    </section>

    <AddDriversDialog v-if="isAdding" :race-id="race.id" :exclude="form.drivers.map((d) => d.driverId)" @add="add" @close="isAdding = false" />

    <section class="panel padded stack">
      <label class="field"><span>Video of the incident</span><input v-model="form.video" class="input" inputmode="url" maxlength="300" placeholder="Link to YouTube" autocomplete="off" /></label>
      <label class="field"><span>What happened</span><textarea v-model="form.description" class="input" rows="5" maxlength="5000" /></label>
      <label class="field"><span>Verdict</span><textarea v-model="form.verdict" class="input" rows="4" maxlength="5000" /></label>
    </section>

    <div v-if="isDeleting" class="panel padded stack">
      <p>Delete this report? This can't be undone.</p>
      <div class="row">
        <button type="button" class="button danger" :disabled="isBusy" @click="start('delete')">Yes, delete</button>
        <button type="button" class="button" @click="isDeleting = false">No</button>
      </div>
    </div>
    <div v-else class="spread">
      <div class="row">
        <button type="button" class="button danger" :disabled="isBusy" @click="isDeleting = true">Delete</button>
        <button v-if="isPublished" type="button" class="button" :disabled="isBusy" @click="start('unpublish')">Unpublish</button>
      </div>
      <div class="row">
        <button class="button" :class="{ primary: isPublished }" :disabled="isBusy || !isChanged">{{ isPublished ? 'Save' : 'Save draft' }}</button>
        <button v-if="!isPublished" type="button" class="button primary" :disabled="isBusy" @click="start('publish')">Publish</button>
      </div>
    </div>
  </form>
</template>

<style scoped>
.driver {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 8.5rem;
  gap: 0.5rem 0.75rem;
  align-items: end;
  padding: 0.8rem 1rem;
  border-top: 1px solid var(--line);
}

.driver > strong {
  grid-column: 1 / -1;
}

.driver > .square {
  justify-self: end;
}

/* Looks like the link that other pages have there. */
.back {
  padding: 0;
  color: inherit;
  font: inherit;
  text-decoration: underline;
  cursor: pointer;
  background: none;
  border: 0;
}

@media (min-width: 48rem) {
  .driver {
    grid-template-columns: minmax(0, 1fr) 17rem 8.5rem auto auto;
  }

  .driver > strong {
    grid-column: auto;
    align-self: center;
  }
}
</style>

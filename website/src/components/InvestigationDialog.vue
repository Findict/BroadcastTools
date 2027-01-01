<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { call } from '../api'
import { formatDate, isUpcoming, seasonName } from '../format'
import { sendMessages } from '../messages'
import { useLeague } from '../store'
import FlagIcon from './FlagIcon.vue'
import FormDialog from './FormDialog.vue'
import RaceDriverPicker from './RaceDriverPicker.vue'
import RacePickerDialog from './RacePickerDialog.vue'

/** Puts drivers under investigation. The rest of the report can follow later. */
const props = defineProps<{ raceId?: number }>()
const emit = defineEmits<{ close: [] }>()

const league = useLeague()
const router = useRouter()

/** What was driven, also when nobody entered the result yet. The latest first, as that is most likely the one. */
const races = computed(() =>
  league.value.data.races
    .filter((r) => league.value.getResults(r.id).length > 0 || (r.startTime !== null && !isUpcoming(r)))
    .sort((a, b) => (b.startTime ?? '').localeCompare(a.startTime ?? '') || (b.roundNumber ?? 0) - (a.roundNumber ?? 0)),
)
const raceId = ref(props.raceId ?? races.value[0].id)
const race = computed(() => league.value.races.get(raceId.value)!)
const isPickingRace = ref(false)
const chosen = ref<number[]>([])
const names = computed(() => chosen.value.map((id) => league.value.drivers.get(id)!.name).join(', '))

/** On the page of a race it is always that one. */
function changeRace() {
  if (props.raceId === undefined) isPickingRace.value = true
}

function pickRace(id: number) {
  if (id !== raceId.value) chosen.value = []
  raceId.value = id
  isPickingRace.value = false
}

/** Set by the button that was pressed. */
const opensReport = ref(false)
let added = 0

async function submit() {
  added = (await call<{ id: number }>('POST', `/races/${raceId.value}/reports`, { drivers: chosen.value.map((driverId) => ({ driverId })) })).id
}

function onClose() {
  emit('close')
  if (added) void sendMessages()
  if (added && opensReport.value) void router.push(`/manage/reports/${added}`)
}
</script>

<template>
  <RacePickerDialog v-if="isPickingRace" :races="races" :current-id="raceId" @pick="pickRace" @close="isPickingRace = false" />
  <FormDialog v-else title="New investigation" button="Start" :submit="submit" :is-disabled="chosen.length === 0" @close="onClose">
    <component :is="props.raceId === undefined ? 'button' : 'div'" type="button" class="race" @click="changeRace">
      <FlagIcon :code="race.flagCode" class="flag" />
      <span class="what">
        <strong>{{ race.title }}</strong>
        <span class="muted small">{{ [seasonName(league.getSeason(race.seasonId)!.season), race.startTime && formatDate(race.startTime)].filter(Boolean).join(' · ') }}</span>
      </span>
      <span v-if="props.raceId === undefined" class="change">Change</span>
    </component>

    <div class="stack drivers">
      <h3>Who was involved?</h3>
      <RaceDriverPicker :key="raceId" v-model="chosen" :race-id="raceId" />
      <p class="small" role="status"><strong v-if="chosen.length > 0">{{ names }}</strong><span v-else class="muted">Nobody chosen yet</span></p>
    </div>
    <p class="muted small">Everyone can see right away that these drivers are under investigation. The rest of the report stays with the stewards until you publish it.</p>
    <template #other>
      <button class="button" :disabled="chosen.length === 0" @click="opensReport = true">Start and write report</button>
    </template>
  </FormDialog>
</template>

<style scoped>
.race {
  display: flex;
  gap: 0.8rem;
  align-items: center;
  width: 100%;
  padding: 0.7rem 0.9rem;
  color: inherit;
  font: inherit;
  text-align: left;
  background: var(--raised);
  border: 1px solid var(--line);
  border-radius: 0.6rem;
}

button.race {
  cursor: pointer;
}

button.race:hover {
  border-color: var(--teal);
}

.flag {
  flex: none;
  font-size: 2rem;
}

.what {
  display: grid;
  flex: 1;
  min-width: 0;
  line-height: 1.3;
}

.change {
  color: var(--teal);
  font-weight: 600;
}

.drivers {
  gap: 0.6rem;
}
</style>

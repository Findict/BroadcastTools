<script setup lang="ts">
import { computed } from 'vue'
import { byPosition, getGroup, setDisqualified, type Place } from '../../shared/finalOrder'
import { ordinal } from '../format'
import { useLeague } from '../store'
import AppIcon from './AppIcon.vue'

/** Lets stewards put the drivers of a race in any order, as long as whoever finished stays ahead of whoever didn't, and disqualify them. */
const props = defineProps<{ raceId: number }>()
/** The drivers, the winner first. */
const order = defineModel<Place[]>({ required: true })

const league = useLeague()
const results = computed(() => new Map(league.value.getResults(props.raceId).map((r) => [r.driverId, r])))
const positions = computed(() => [...results.value.values()].map((r) => r.position).sort((a, b) => a - b))
const rows = computed(() =>
  order.value.map((place) => {
    const { status, trackPosition } = results.value.get(place.driverId)!
    return { ...place, status, trackPosition, group: getGroup({ ...place, status }), name: league.value.drivers.get(place.driverId)?.name }
  }),
)
const track = computed(() => [...results.value.values()].map((r) => ({ driverId: r.driverId, isDisqualified: false, position: r.trackPosition })).sort(byPosition))
const isAsOnTrack = computed(() => rows.value.every((r, i) => !r.isDisqualified && r.driverId === track.value[i].driverId))
const toPlace = ({ driverId, isDisqualified }: Place): Place => ({ driverId, isDisqualified })

function move(from: number, wanted: number) {
  const { group } = rows.value[from]
  const [first, last] = [rows.value.findIndex((r) => r.group === group), rows.value.findLastIndex((r) => r.group === group)]
  const to = Math.min(Math.max(wanted, first), last)
  const next = [...order.value]
  next.splice(to, 0, ...next.splice(from, 1))
  order.value = next
}

function moveTo(from: number, input: HTMLInputElement) {
  const index = positions.value.findIndex((p) => p >= Number(input.value))
  if (Number(input.value) > 0) move(from, index < 0 ? order.value.length - 1 : index)
  input.value = String(positions.value[from])
}

const disqualify = (driverId: number, isDisqualified: boolean) => (order.value = setDisqualified(rows.value, driverId, isDisqualified).map(toPlace))

function choose(select: HTMLSelectElement) {
  disqualify(Number(select.value), true)
  select.value = ''
}
</script>

<template>
  <div class="stack">
    <ol class="panel">
      <li v-for="(row, index) in rows" :key="row.driverId" :class="{ moved: row.isDisqualified || row.trackPosition !== positions[index] }">
        <label><span class="hidden">Position of {{ row.name }}</span><input class="input" type="number" inputmode="numeric" min="1" :value="positions[index]" @change="moveTo(index, $event.target as HTMLInputElement)" /></label>
        <span class="who">
          <strong>{{ row.name }}</strong>
          <span class="small muted">{{ ordinal(row.trackPosition) }} on track</span>
        </span>
        <span v-if="row.group > 0" class="badge out">{{ row.isDisqualified ? 'DSQ' : 'DNF' }}</span>
        <button v-if="row.isDisqualified" type="button" class="button" :aria-label="`Undo the disqualification of ${row.name}`" @click="disqualify(row.driverId, false)">Undo</button>
        <span v-else class="buttons">
          <button type="button" class="button square" :aria-label="`${row.name} up`" :disabled="rows[index - 1]?.group !== row.group" @click="move(index, index - 1)"><AppIcon name="up" /></button>
          <button type="button" class="button square" :aria-label="`${row.name} down`" :disabled="rows[index + 1]?.group !== row.group" @click="move(index, index + 1)"><AppIcon name="down" /></button>
        </span>
      </li>
    </ol>
    <div class="spread">
      <select class="input disqualify" aria-label="Disqualify a driver" @change="choose($event.target as HTMLSelectElement)">
        <option value="">Disqualify a driver…</option>
        <option v-for="row in rows.filter((r) => !r.isDisqualified)" :key="row.driverId" :value="row.driverId">{{ row.name }}</option>
      </select>
      <button v-if="!isAsOnTrack" type="button" class="button" @click="order = track.map(toPlace)">Back to the order on track</button>
    </div>
    <p class="muted small">Whoever is disqualified ends up behind everyone else, without points.</p>
  </div>
</template>

<style scoped>
ol {
  margin: 0;
  padding: 0;
  list-style: none;
}

li {
  display: flex;
  gap: 0.75rem;
  align-items: center;
  padding: 0.5rem 0.75rem;
}

li + li {
  border-top: 1px solid var(--line);
}

.moved {
  background: rgb(243 207 107 / 10%);
}

label > .input {
  width: 3.6rem;
  padding: 0.4rem;
  font: italic 800 1.4rem/1 var(--heavy);
  text-align: center;
  appearance: textfield;
}

.disqualify {
  width: auto;
}

.who {
  display: grid;
  flex: 1;
  min-width: 0;
}

.buttons {
  display: flex;
  gap: 0.35rem;
}
</style>

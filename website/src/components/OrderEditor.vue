<script setup lang="ts">
import { computed } from 'vue'
import { byPosition } from '../../shared/finalOrder'
import { ordinal } from '../format'
import { useLeague } from '../store'
import AppIcon from './AppIcon.vue'

/** Lets stewards put the drivers of a race in any order, as long as whoever finished stays ahead of whoever didn't. */
const props = defineProps<{ raceId: number }>()
/** The drivers, the winner first. */
const order = defineModel<number[]>({ required: true })

const league = useLeague()
const results = computed(() => new Map(league.value.getResults(props.raceId).map((r) => [r.driverId, r])))
const positions = computed(() => [...results.value.values()].map((r) => r.position).sort((a, b) => a - b))
const finishers = computed(() => order.value.filter((id) => results.value.get(id)!.status !== 'dnf').length)
const track = computed(() => [...results.value.values()].map((r) => ({ driverId: r.driverId, position: r.trackPosition })).sort(byPosition).map((r) => r.driverId))
const isAsOnTrack = computed(() => order.value.join() === track.value.join())

function move(from: number, wanted: number) {
  const [first, last] = from < finishers.value ? [0, finishers.value - 1] : [finishers.value, order.value.length - 1]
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
</script>

<template>
  <div class="stack">
    <ol class="panel">
      <li v-for="(driverId, index) in order" :key="driverId" :class="{ moved: results.get(driverId)!.trackPosition !== positions[index] }">
        <label><span class="hidden">Position of {{ league.drivers.get(driverId)?.name }}</span><input class="input" type="number" inputmode="numeric" min="1" :value="positions[index]" @change="moveTo(index, $event.target as HTMLInputElement)" /></label>
        <span class="who">
          <strong>{{ league.drivers.get(driverId)?.name }}</strong>
          <span class="small muted">{{ ordinal(results.get(driverId)!.trackPosition) }} on track</span>
        </span>
        <span v-if="results.get(driverId)!.status === 'dnf'" class="badge out">DNF</span>
        <span class="buttons">
          <button type="button" class="button square" :aria-label="`${league.drivers.get(driverId)?.name} up`" :disabled="index === 0 || index === finishers" @click="move(index, index - 1)"><AppIcon name="up" /></button>
          <button type="button" class="button square" :aria-label="`${league.drivers.get(driverId)?.name} down`" :disabled="index === finishers - 1 || index === order.length - 1" @click="move(index, index + 1)"><AppIcon name="down" /></button>
        </span>
      </li>
    </ol>
    <p v-if="!isAsOnTrack"><button type="button" class="button" @click="order = [...track]">Back to the order on track</button></p>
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

.input {
  width: 3.6rem;
  padding: 0.4rem;
  font: italic 800 1.4rem/1 var(--heavy);
  text-align: center;
  appearance: textfield;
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

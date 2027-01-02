<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Reminder } from '../../shared/reminders'
import { todoKinds, todoPermission, type TodoKind } from '../../shared/todo'
import { call } from '../api'
import { loadMe, may, showMessage } from '../store'
import BlockedNote from './BlockedNote.vue'

/** When an editor or admin hears about what is waiting for them. Every choice is saved right away. */
const props = defineProps<{ reminder: Reminder }>()

const names: Record<TodoKind, string> = {
  articles: 'Articles by drivers that need a review',
  reviews: 'Articles that I am reviewing',
  stories: 'Race reports that need approval',
  flagged: 'Race reports flagged by an editor',
  claims: 'Driver profiles to confirm',
  newDrivers: 'New drivers to approve',
  names: 'Requests for other names',
}
const kinds = computed(() => todoKinds.filter((kind) => may(todoPermission[kind])))

/** Monday first. */
const days = [1, 2, 3, 4, 5, 6, 0].map((id) => ({ id, name: new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone: 'UTC' }).format(Date.UTC(2023, 0, 1 + id)) }))
const times = computed(() => {
  const all = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`)
  return [...new Set([...all, form.value.time])].sort()
})

const here = Intl.DateTimeFormat().resolvedOptions().timeZone
const pick = () => ({ ...props.reminder, days: [...props.reminder.days], kinds: [...props.reminder.kinds], ...(!props.reminder.isOn && { timeZone: here }) })
const form = ref(pick())
const isBusy = ref(false)

/** Counts the changes, as someone can click on the next day while the last one is being saved. */
let changes = 0
let last: Promise<unknown> = Promise.resolve()

/** Only the newest choices are saved, one time after the other. */
function submit() {
  const change = ++changes
  last = last.then(async () => {
    if (change !== changes) return
    try {
      // The time is always the one on their own clock.
      await call('PUT', '/me/reminder', { ...form.value, timeZone: here })
      if (change === changes) showMessage('Saved')
    } catch (error) {
      showMessage((error as Error).message, true)
    }
    if (change !== changes) return
    await loadMe()
    if (change === changes) form.value = pick()
  })
}

async function test() {
  isBusy.value = true
  await last
  try {
    await call('POST', '/me/reminder/test')
    showMessage('Sent, have a look in Discord')
  } catch (error) {
    showMessage((error as Error).message, true)
  }
  // Also tells whether Discord refused it.
  await loadMe()
  isBusy.value = false
}
</script>

<template>
  <section class="panel">
    <h2>Reminder</h2>
    <div class="padded stack">
      <label class="check"><input v-model="form.isOn" type="checkbox" @change="submit" />Send me a private message in Discord when something is waiting for me</label>
      <template v-if="form.isOn">
        <fieldset>
          <legend>On these days</legend>
          <div class="days">
            <label v-for="day in days" :key="day.id" :class="{ on: form.days.includes(day.id) }"><input v-model="form.days" type="checkbox" class="hidden" :value="day.id" @change="submit" />{{ day.name }}</label>
          </div>
        </fieldset>
        <label class="field time">
          <span>At</span>
          <select v-model="form.time" class="input" @change="submit">
            <option v-for="time in times" :key="time">{{ time }}</option>
          </select>
          <span class="small">In the time zone {{ form.timeZone.replaceAll('_', ' ') }}</span>
        </label>
        <fieldset>
          <legend>About</legend>
          <div class="choices">
            <label v-for="kind in kinds" :key="kind" class="check"><input v-model="form.kinds" type="checkbox" :value="kind" @change="submit" />{{ names[kind] }}</label>
          </div>
        </fieldset>
        <p class="small muted">It is one message with how many there are of each. When nothing is waiting, you get none.</p>
        <BlockedNote v-if="reminder.isBlocked" />
        <p><button type="button" class="button" :disabled="isBusy" @click="test">Send it to me now</button></p>
      </template>
    </div>
  </section>
</template>

<style scoped>
fieldset {
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}

legend {
  margin-bottom: 0.3rem;
  padding: 0;
  color: var(--muted);
  font-size: 0.9rem;
  font-weight: 500;
}

.choices {
  display: grid;
  justify-items: start;
}

.days {
  position: relative;
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.days > label {
  display: grid;
  place-items: center;
  min-width: 3.25rem;
  min-height: 2.75rem;
  font-weight: 600;
  cursor: pointer;
  background: #0c1d24;
  border: 1px solid rgb(143 214 193 / 30%);
  border-radius: 0.6rem;
}

.days > .on {
  color: #07211b;
  background: var(--teal);
  border-color: transparent;
}

.days > label:focus-within {
  outline: 2px solid var(--lime);
  outline-offset: 2px;
}

.time {
  max-width: 16rem;
}
</style>

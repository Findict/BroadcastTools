<script setup lang="ts">
import { buildCalendar } from '../../shared/calendar'
import type { Race } from '../../shared/league'
import { calendarUrl } from '../api'
import { download } from '../download'
import { showMessage, useLeague } from '../store'
import AppDialog from './AppDialog.vue'
import AppIcon from './AppIcon.vue'

const props = defineProps<{ race: Race }>()
const emit = defineEmits<{ close: [] }>()

const league = useLeague()

const subscribeUrl = calendarUrl.replace(/^https?:/, 'webcal:')
const googleUrl = `https://calendar.google.com/calendar/render?${new URLSearchParams({ cid: subscribeUrl })}`

function downloadRace() {
  const text = buildCalendar([props.race], league.value.data.seasons, location.origin + import.meta.env.BASE_URL.replace(/\/$/, ''))
  download(new Blob([text], { type: 'text/calendar' }), `${props.race.title}.ics`)
  emit('close')
}

async function copy() {
  await navigator.clipboard.writeText(calendarUrl).then(
    () => showMessage('Copied'),
    () => showMessage('Copying did not work.', true),
  )
  emit('close')
}
</script>

<template>
  <AppDialog title="Add to calendar" @close="emit('close')">
    <section class="stack">
      <div>
        <h3>All races</h3>
        <p class="muted">New races and other times appear in your calendar by themselves.</p>
      </div>
      <div class="options">
        <a :href="subscribeUrl" class="button primary">Apple or Outlook</a>
        <a :href="googleUrl" target="_blank" rel="noopener" class="button primary">Google Calendar</a>
        <button class="button" @click="copy">Copy the link</button>
      </div>
    </section>
    <section class="stack">
      <div>
        <h3>Only the {{ race.title }}</h3>
        <p class="muted">This one doesn't change when the race is moved.</p>
      </div>
      <div class="options"><button class="button" @click="downloadRace"><AppIcon name="download" />Download</button></div>
    </section>
  </AppDialog>
</template>

<style scoped>
.options {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(10rem, 100%), 1fr));
  gap: 0.6rem;
}

section + section {
  padding-top: 1.25rem;
  border-top: 1px solid var(--line);
}
</style>

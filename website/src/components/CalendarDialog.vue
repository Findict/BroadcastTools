<script setup lang="ts">
import { computed, ref } from 'vue'
import { buildCalendar } from '../../shared/calendar'
import type { Race, Season } from '../../shared/league'
import { calendarUrl } from '../api'
import { download } from '../download'
import { seasonName } from '../format'
import { showMessage, useLeague } from '../store'
import AppDialog from './AppDialog.vue'
import AppIcon from './AppIcon.vue'

const props = defineProps<{ season: Season; /** Leave out to only offer whole seasons. */ race?: Race }>()
const emit = defineEmits<{ close: [] }>()

const league = useLeague()

const choice = ref<'season' | 'all'>('season')
const url = computed(() => calendarUrl(choice.value === 'season' ? props.season.id : undefined))
const subscribeUrl = computed(() => url.value.replace(/^https?:/, 'webcal:'))

function downloadFile(races: Race[], name: string) {
  const text = buildCalendar(races, league.value.data.seasons, location.origin + import.meta.env.BASE_URL.replace(/\/$/, ''), `SSR ${name}`)
  download(new Blob([text], { type: 'text/calendar' }), `SSR ${name}.ics`)
}

async function copy() {
  await navigator.clipboard.writeText(url.value).then(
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
        <h3>Google Calendar</h3>
        <p class="muted">Or any other app that can open a calendar file. Races don't change in your calendar when they are moved.</p>
      </div>
      <div class="options">
        <button class="button primary" @click="downloadFile(league.getSeason(season.id)!.races, seasonName(season))"><AppIcon name="download" />All of {{ seasonName(season) }}</button>
        <button v-if="race" class="button" @click="downloadFile([race], race.title)"><AppIcon name="download" />Only this race</button>
      </div>
      <p>Then open <a href="https://calendar.google.com/calendar/r/settings/export" target="_blank" rel="noopener">Import &amp; export</a> in Google Calendar on a computer, and choose the file there.</p>
    </section>
    <section class="stack">
      <div>
        <h3>Apple, Outlook and others</h3>
        <p class="muted">New races and other times appear in your calendar by themselves.</p>
      </div>
      <div role="radiogroup" aria-label="Which races">
        <label class="check"><input v-model="choice" type="radio" value="season" /><span>All races of {{ seasonName(season) }}</span></label>
        <label class="check"><input v-model="choice" type="radio" value="all" /><span>All races, also of later seasons</span></label>
      </div>
      <div class="options">
        <a :href="subscribeUrl" class="button primary">Apple or Outlook</a>
        <button class="button" @click="copy">Copy the link</button>
      </div>
    </section>
  </AppDialog>
</template>

<style scoped>
.check {
  display: flex;
}

.options {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(11rem, 100%), 1fr));
  gap: 0.6rem;
}

section + section {
  padding-top: 1.25rem;
  border-top: 1px solid var(--line);
}
</style>

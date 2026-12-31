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
const googleUrl = computed(() => `https://calendar.google.com/calendar/render?${new URLSearchParams({ cid: subscribeUrl.value })}`)

function downloadRace(race: Race) {
  const text = buildCalendar([race], league.value.data.seasons, location.origin + import.meta.env.BASE_URL.replace(/\/$/, ''))
  download(new Blob([text], { type: 'text/calendar' }), `${race.title}.ics`)
  emit('close')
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
      <div role="radiogroup" aria-label="Which races">
        <label class="check"><input v-model="choice" type="radio" value="season" /><span>All races of {{ seasonName(season) }}</span></label>
        <label class="check"><input v-model="choice" type="radio" value="all" /><span>All races, also of later seasons</span></label>
      </div>
      <p class="muted">New races and other times appear in your calendar by themselves.</p>
      <div class="options">
        <a :href="subscribeUrl" class="button primary">Apple or Outlook</a>
        <a :href="googleUrl" target="_blank" rel="noopener" class="button primary">Google Calendar</a>
        <button class="button" @click="copy">Copy the link</button>
      </div>
    </section>
    <section v-if="race" class="stack">
      <div>
        <h3>Only the {{ race.title }}</h3>
        <p class="muted">This one doesn't change when the race is moved.</p>
      </div>
      <div class="options"><button class="button" @click="downloadRace(race)"><AppIcon name="download" />Download</button></div>
    </section>
  </AppDialog>
</template>

<style scoped>
.check {
  display: flex;
}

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

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Race } from '../../shared/league'
import { formatDate, normalize, plural, seasonName } from '../format'
import { useLeague } from '../store'
import AppDialog from './AppDialog.vue'
import FlagIcon from './FlagIcon.vue'

/** Chooses one of the races that were already driven, the latest first. */
const props = defineProps<{ races: Race[]; currentId: number }>()
const emit = defineEmits<{ close: []; pick: [id: number] }>()

const league = useLeague()
const search = ref('')
const seasonId = ref(league.value.races.get(props.currentId)!.seasonId)
const seasons = computed(() => league.value.seasons.map((s) => s.season).filter((s) => props.races.some((r) => r.seasonId === s.id)))

const rows = computed(() =>
  props.races.map((race) => {
    const season = seasonName(league.value.getSeason(race.seasonId)!.season)
    const winner = league.value.getResults(race.id)[0]
    const reports = league.value.getReports(race.id).length
    const date = race.startTime && formatDate(race.startTime)
    return {
      race,
      season,
      sub: [race.roundNumber === null ? null : `Round ${race.roundNumber}`, date, winner ? `Won by ${league.value.drivers.get(winner.driverId)!.name}` : 'No result yet'].filter(Boolean).join(' · '),
      reports: reports > 0 ? plural(reports, 'report') : '',
      text: normalize(`${race.title} ${season} ${date ?? ''}`),
    }
  }),
)
const isSearching = computed(() => search.value.trim() !== '')
const shown = computed(() => {
  const words = normalize(search.value).split(/\s+/).filter(Boolean)
  return rows.value.filter((r) => (isSearching.value ? words.every((word) => r.text.includes(word)) : r.race.seasonId === seasonId.value))
})
</script>

<template>
  <AppDialog title="Which race?" @close="emit('close')">
    <div class="filters">
      <input v-model="search" type="search" class="input" placeholder="Search all seasons" aria-label="Search all seasons" autocomplete="off" />
      <select v-model="seasonId" class="input" aria-label="Season" :disabled="isSearching">
        <option v-for="season in seasons" :key="season.id" :value="season.id">{{ seasonName(season) }}</option>
      </select>
    </div>
    <div class="list">
      <button v-for="{ race, season, sub, reports } in shown" :key="race.id" type="button" :aria-pressed="race.id === currentId" @click="emit('pick', race.id)">
        <FlagIcon :code="race.flagCode" class="flag" />
        <span class="what"><strong>{{ race.title }}</strong><span class="muted small">{{ isSearching ? `${season} · ${sub}` : sub }}</span></span>
        <span v-if="reports" class="badge">{{ reports }}</span>
      </button>
      <p v-if="shown.length === 0" class="empty">Nothing found.</p>
    </div>
  </AppDialog>
</template>

<style scoped>
.filters {
  display: flex;
  gap: 0.6rem;
}

.filters > select {
  flex: none;
  width: auto;
}

.list {
  height: min(30rem, 60dvh);
  overflow-y: auto;
  background: #0c1d24;
  border-radius: 0.6rem;
}

button {
  display: flex;
  gap: 0.8rem;
  align-items: center;
  width: 100%;
  min-height: 3.5rem;
  padding: 0.4rem 0.9rem;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  background: none;
  border: 0;
}

button + button {
  border-top: 1px solid var(--line);
}

button:hover {
  background: rgb(143 214 193 / 8%);
}

button[aria-pressed='true'] {
  background: rgb(220 244 140 / 12%);
  box-shadow: inset 3px 0 var(--lime);
}

button:focus-visible {
  outline-offset: -2px;
}

.flag {
  flex: none;
  font-size: 1.5rem;
}

.what {
  display: grid;
  flex: 1;
  min-width: 0;
  line-height: 1.3;
}
</style>

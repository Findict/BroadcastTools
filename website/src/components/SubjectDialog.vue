<script setup lang="ts">
import { computed, ref } from 'vue'
import { MAX_SUBJECTS, type Subject, type SubjectType } from '../../shared/articles'
import { normalize, seasonName } from '../format'
import { useLeague } from '../store'
import { getSubjects, subjectNames, type SubjectView } from '../subjects'
import AppDialog from './AppDialog.vue'
import FlagIcon from './FlagIcon.vue'

/** Chooses what an article is about: any number of races, drivers, seasons and steward reports. */
const chosen = defineModel<Subject[]>({ required: true })
const emit = defineEmits<{ close: [] }>()

const MAX_FOUND = 50

const league = useLeague()
const all = computed(() => getSubjects(league.value))
const search = ref('')
const tab = ref<SubjectType>('race')
/** The one with the latest race, as that is what most articles are about. */
const seasonId = ref((league.value.seasons.find((s) => s.racesDone > 0) ?? league.value.seasons[0])?.season.id)

const isChosen = (subject: Subject) => chosen.value.some((c) => c.type === subject.type && c.id === subject.id)
const count = (type: SubjectType) => chosen.value.filter((c) => c.type === type).length

const found = computed<SubjectView[]>(() => {
  const words = normalize(search.value).split(/\s+/).filter(Boolean)
  if (words.length > 0) {
    return Object.values(all.value).flat().filter((s) => {
      const text = normalize(`${s.name} ${s.sub}`)
      return words.every((word) => text.includes(word))
    })
  }
  return tab.value === 'race' ? all.value.race.filter((s) => league.value.races.get(s.id)!.seasonId === seasonId.value) : all.value[tab.value]
})
const isSearching = computed(() => search.value.trim() !== '')
const shown = computed(() => (isSearching.value ? found.value.slice(0, MAX_FOUND) : found.value))

function toggle(subject: SubjectView) {
  chosen.value = isChosen(subject) ? chosen.value.filter((c) => c.type !== subject.type || c.id !== subject.id) : [...chosen.value, { type: subject.type, id: subject.id }]
}
</script>

<template>
  <AppDialog title="What is it about?" @close="emit('close')">
    <input v-model="search" type="search" class="input" placeholder="Search everything" aria-label="Search everything" autocomplete="off" />
    <div class="choices">
      <div v-if="!isSearching" class="tabs" role="tablist">
        <button v-for="(text, type) in subjectNames" :key="type" type="button" role="tab" :aria-selected="tab === type" @click="tab = type">{{ text }}<template v-if="count(type) > 0"> ({{ count(type) }})</template></button>
      </div>
      <select v-if="!isSearching && tab === 'race'" v-model="seasonId" class="input" aria-label="Season">
        <option v-for="{ season } in league.seasons" :key="season.id" :value="season.id">{{ seasonName(season) }}</option>
      </select>
      <div class="list">
        <label v-for="subject in shown" :key="subject.key" class="check">
          <input type="checkbox" :checked="isChosen(subject)" :disabled="!isChosen(subject) && chosen.length >= MAX_SUBJECTS" @change="toggle(subject)" />
          <span class="name">{{ subject.name }}<span class="muted small">{{ subject.sub }}</span></span>
          <FlagIcon v-if="subject.flagCode" :code="subject.flagCode" />
        </label>
        <p v-if="found.length === 0" class="empty">{{ isSearching ? 'Nothing found.' : 'There is nothing here yet.' }}</p>
        <p v-else-if="found.length > shown.length" class="empty">And {{ found.length - shown.length }} more. Type a bit more to find them.</p>
      </div>
    </div>
    <div class="spread">
      <span class="muted" role="status">{{ chosen.length === 0 ? 'Nothing chosen' : `${chosen.length} chosen` }}</span>
      <button type="button" class="button primary" @click="emit('close')">Done</button>
    </div>
  </AppDialog>
</template>

<style scoped>
/* Always the same height, so nothing jumps while searching. */
.choices {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  height: min(32rem, 55dvh);
}

.tabs {
  flex: none;
}

.list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  background: #0c1d24;
  border-radius: 0.6rem;
}

.check {
  display: flex;
  gap: 0.75rem;
  padding: 0.4rem 0.9rem;
}

.check + .check {
  border-top: 1px solid var(--line);
}

.check:hover {
  background: rgb(143 214 193 / 8%);
}

.name {
  display: grid;
  flex: 1;
  min-width: 0;
  font-weight: 600;
}

.name > span {
  font-weight: 400;
}
</style>

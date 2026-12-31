<script setup lang="ts">
import { computed } from 'vue'
import type { Race } from '../../shared/league'
import { videoUrl } from '../../shared/video'
import { formatCountdown, formatDate, formatDay, formatTime, isUpcoming, plural, seasonName } from '../format'
import { useLeague } from '../store'
import FlagIcon from './FlagIcon.vue'

/** The top of the page of a race, or with a title of its own that of something about that race. The slot is for buttons. */
const props = defineProps<{ race: Race; title?: string }>()

const league = useLeague()
const view = computed(() => league.value.getSeason(props.race.seasonId)!)
const details = computed(() => {
  const { startTime, laps } = props.race
  const when = startTime === null ? 'No date yet' : isUpcoming(props.race) ? `${formatDay(startTime)}, ${formatTime(startTime)}` : formatDate(startTime)
  return [when, laps && !props.title ? plural(laps, 'lap') : null].filter(Boolean).join(' · ')
})
</script>

<template>
  <header class="hero">
    <FlagIcon :code="race.flagCode" class="flag" />
    <div class="what">
      <p class="above">
        <RouterLink v-if="title" :to="`/races/${race.id}`">{{ race.title }}, {{ seasonName(view.season) }}</RouterLink>
        <template v-else>
          <RouterLink :to="`/seasons/${view.season.id}?tab=races`">{{ seasonName(view.season) }}</RouterLink>
          <template v-if="race.roundNumber !== null"> · Round {{ race.roundNumber }} of {{ view.races.length }}</template>
        </template>
      </p>
      <h1>{{ title ?? race.title }}</h1>
      <p class="details">{{ details }}<span v-if="isUpcoming(race)" class="badge lime">{{ formatCountdown(race.startTime!) }}</span></p>
    </div>
    <div class="actions">
      <a v-if="race.videoId && !title" :href="videoUrl(race.videoId)" target="_blank" rel="noopener" class="button watch">
        <svg viewBox="0 0 28 20" aria-hidden="true"><rect width="28" height="20" rx="5.5" fill="#f03" /><path d="M11.2 5.7v8.6l7.4-4.3z" fill="#fff" /></svg>
        Watch on YouTube
      </a>
      <div class="row"><slot /></div>
    </div>
  </header>
</template>

<style scoped>
.hero {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 1rem;
  align-items: center;
}

/* Without a flag, the text takes its place. */
.what:first-child {
  grid-column: 1 / -1;
}

.flag {
  font-size: 2.7rem;
  box-shadow: 0 2px 6px rgb(0 0 0 / 50%);
}

.above {
  margin-bottom: 0.2rem;
  color: var(--lime);
  font-weight: 600;
}

.above > a {
  color: inherit;
}

h1 {
  font-size: clamp(1.9rem, 8vw, 3.2rem);
}

.details {
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem 0.75rem;
  align-items: center;
  margin-top: 0.4rem;
}

.actions {
  display: grid;
  grid-column: 1 / -1;
  gap: 0.6rem;
}

.row:empty,
.actions:not(:has(.button)) {
  display: none;
}

/* The colours of YouTube, so it stands out from the buttons of this site. */
.watch {
  color: #0f0f0f;
  background: #fff;
  border-color: transparent;
}

.watch:hover {
  background: #e3e9ea;
}

.watch > svg {
  flex: none;
  width: 1.75rem;
  height: 1.25rem;
}

@media (min-width: 48rem) {
  .hero {
    grid-template-columns: auto minmax(0, 1fr) auto;
    gap: 1.5rem;
    padding: 1.75rem;
  }

  .what:first-child {
    grid-column: 1 / 3;
  }

  .flag {
    font-size: 4.6rem;
  }

  .actions {
    grid-column: auto;
    justify-items: end;
  }
}
</style>

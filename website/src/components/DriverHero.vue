<script setup lang="ts">
import { computed } from 'vue'
import type { Career } from '../../shared/standings'
import { ordinal, plural, seasonName } from '../format'
import FlagIcon from './FlagIcon.vue'
import StatTiles from './StatTiles.vue'
import TeamLogo from './TeamLogo.vue'

/** The card of a driver, like the one in the broadcast. */
const props = defineProps<{ career: Career; isLink?: boolean }>()

/** The season they are in now, or were in last. */
const latest = computed(() => props.career.seasons.find((s) => s.standing !== null))
const isCurrent = computed(() => latest.value !== undefined && ['running', 'upcoming'].includes(latest.value.view.status))

const stats = computed(() => {
  const c = props.career
  const best = c.bestResult
  const season = c.bestSeason
  return [
    c.titles > 0 ? { label: c.titles === 1 ? 'Championship' : 'Championships', value: c.titles, isGold: true } : null,
    c.wins > 0
      ? { label: c.wins === 1 ? 'Win' : 'Wins', value: c.wins, detail: `${Math.round((100 * c.wins) / c.results.length)}% of races` }
      : best && { label: 'Best finish', value: ordinal(best.position), detail: best.race.title },
    c.podiums > 0 ? { label: c.podiums === 1 ? 'Podium' : 'Podiums', value: c.podiums } : null,
    c.titles === 0 && season ? { label: 'Best season', value: ordinal(season.standing!.position), detail: seasonName(season.view.season) } : null,
    c.fastestLaps > 0 ? { label: c.fastestLaps === 1 ? 'Fastest lap' : 'Fastest laps', value: c.fastestLaps } : null,
    { label: c.results.length === 1 ? 'Race' : 'Races', value: c.results.length, detail: c.seasons.length > 0 ? plural(c.seasons.length, 'season') : null },
    c.points > 0 ? { label: 'Points', value: c.points } : null,
    c.averageFinish !== null ? { label: 'Average finish', value: c.averageFinish.toFixed(1), detail: c.retirements > 0 ? plural(c.retirements, 'retirement') : null } : null,
  ].filter((s) => s !== null)
})
</script>

<template>
  <section class="hero">
    <div class="head">
      <div class="who">
        <component :is="isLink ? 'h2' : 'h1'">
          <RouterLink v-if="isLink" :to="`/drivers/${career.driver.id}`">{{ career.driver.name }}</RouterLink>
          <template v-else>{{ career.driver.name }}</template>
        </component>
        <p v-if="career.driver.nickname" class="nickname">“{{ career.driver.nickname }}”</p>
      </div>
      <FlagIcon :code="career.driver.flagCode" class="flag" />
    </div>
    <div v-if="latest" class="team">
      <TeamLogo :team="latest.standing!.team" size="3rem" />
      <p>
        <strong>{{ latest.standing!.team?.name ?? 'Reserve driver' }}</strong>
        <span class="muted small">{{ isCurrent ? '' : 'Last seen in ' }}{{ seasonName(latest.view.season) }}</span>
      </p>
      <span v-if="latest.standing!.entry.driverNumber !== null" class="number">{{ latest.standing!.entry.driverNumber }}</span>
    </div>
    <slot />
    <StatTiles v-if="career.results.length > 0" :stats="stats" />
    <p v-else class="muted">Hasn't raced yet.</p>
  </section>
</template>

<style scoped>
.hero {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1rem;
  padding: 1.25rem;
  background: linear-gradient(100deg, rgb(7 20 26 / 88%), rgb(7 20 26 / 55%)), url('../streaks.webp') top / cover;
  border-radius: 1rem;
}

/* The golden border of the card in the broadcast. */
.hero::after {
  position: absolute;
  inset: 0;
  padding: 2.5px;
  pointer-events: none;
  content: '';
  background: var(--gold-line);
  border-radius: inherit;
  -webkit-mask: linear-gradient(black, black) content-box, linear-gradient(black, black);
  -webkit-mask-composite: xor;
  mask: linear-gradient(black, black) content-box, linear-gradient(black, black);
  mask-composite: exclude;
}

.head,
.team {
  display: flex;
  gap: 0.9rem;
  align-items: center;
}

.who {
  flex: 1;
  min-width: 0;
}

h2 {
  font-size: clamp(1.9rem, 7vw, 2.6rem);
}

h2 > a {
  color: inherit;
  text-decoration: none;
}

.nickname {
  color: var(--lime);
  font-size: 1.15rem;
  font-style: italic;
}

.flag {
  align-self: flex-start;
  font-size: 2.4rem;
  box-shadow: 0 2px 6px rgb(0 0 0 / 50%);
}

.team > p {
  display: grid;
  flex: 1;
  min-width: 0;
  font-size: 1.1rem;
}

.number {
  padding: 0 0.3rem;
  color: transparent;
  font: italic 800 3.2rem/1 var(--heavy);
  background: linear-gradient(white 35%, #f3cf6b 80%, #c98a17);
  -webkit-background-clip: text;
  background-clip: text;
}
</style>

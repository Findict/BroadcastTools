<script setup lang="ts">
import FlagIcon from '../components/FlagIcon.vue'
import TeamLogo from '../components/TeamLogo.vue'
import { formatPeriod, plural, seasonName, statusName } from '../format'
import { useLeague } from '../store'

const league = useLeague()
</script>

<template>
  <div class="page">
    <h1>Seasons</h1>
    <ul>
      <li v-for="view in league.seasons" :key="view.season.id">
        <RouterLink :to="`/seasons/${view.season.id}`" class="panel">
          <span class="spread">
            <strong class="title">{{ seasonName(view.season) }}</strong>
            <span v-if="view.status !== 'finished'" class="badge" :class="{ lime: view.status === 'running' || view.status === 'upcoming' }">{{ statusName[view.status] }}</span>
          </span>
          <span class="muted small">{{ formatPeriod(view) }} · {{ plural(view.races.length, 'race') }} · {{ plural(view.drivers.length, 'driver') }}</span>
          <template v-if="view.racesDone > 0">
            <span v-if="view.drivers[0]" class="best">
              <TeamLogo :team="view.drivers[0].team" />
              <span class="who"><span class="label">{{ view.status === 'finished' ? 'Drivers Champion' : 'Leading driver' }}</span><span class="name">{{ view.drivers[0].driver.name }}</span></span>
              <FlagIcon :code="view.drivers[0].driver.flagCode" class="flag" />
            </span>
            <span v-if="view.teams[0]" class="best">
              <TeamLogo :team="view.teams[0].team" />
              <span class="who"><span class="label">{{ view.status === 'finished' ? 'Constructors Champion' : 'Leading team' }}</span><span class="name">{{ view.teams[0].team.name }}</span></span>
              <FlagIcon :code="view.teams[0].team.flagCode" class="flag" />
            </span>
          </template>
          <span v-else-if="view.nextRace" class="best">
            <span class="who"><span class="label">First race</span><span class="name">{{ view.nextRace.title }}</span></span>
            <FlagIcon :code="view.nextRace.flagCode" class="flag" />
          </span>
        </RouterLink>
      </li>
    </ul>
  </div>
</template>

<style scoped>
ul {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(19rem, 100%), 1fr));
  gap: 1rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

a {
  display: grid;
  gap: 0.6rem;
  align-content: start;
  height: 100%;
  padding: 1rem;
  color: inherit;
  text-decoration: none;
}

a:hover {
  border-color: var(--teal);
}

a > .spread:first-child {
  padding: 0;
}

.title {
  font: italic 800 1.9rem/1 var(--heavy);
}

.best {
  display: flex;
  gap: 0.75rem;
  align-items: center;
}

.who {
  display: grid;
  flex: 1;
  min-width: 0;
}

.flag {
  font-size: 1.5rem;
}

.name {
  font-weight: 600;
}
</style>

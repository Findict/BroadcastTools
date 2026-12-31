<script setup lang="ts">
import { computed } from 'vue'
import type { ScoredResult, SeasonView } from '../../shared/standings'
import { me } from '../store'
import FlagIcon from './FlagIcon.vue'

/** Every result of a season at a glance. Scrolls sideways on a phone. */
const props = defineProps<{ view: SeasonView }>()

const drivers = computed(() =>
  props.view.drivers
    .filter((d) => d.results.length > 0)
    .map((d) => ({ ...d, lost: d.results.filter((r) => d.droppedRaceIds.has(r.raceId)).reduce((total, r) => total + r.points, 0) })),
)
const hasDropped = computed(() => drivers.value.some((d) => d.droppedRaceIds.size > 0))

/** What to show instead of a position. */
const unplaced = (result: ScoredResult) => (result.isDisqualified ? 'DSQ' : result.status === 'dnf' ? 'DNF' : undefined)
</script>

<template>
  <div class="scroll" tabindex="0" role="region" aria-label="All results">
    <table>
      <thead>
        <tr>
          <th class="driver">Driver</th>
          <th v-for="race in view.races" :key="race.id">
            <RouterLink :to="`/races/${race.id}`" :title="race.title" :aria-label="race.title">
              <FlagIcon :code="race.flagCode" />
              <span>{{ race.flagCode?.toUpperCase() ?? race.roundNumber ?? '–' }}</span>
            </RouterLink>
          </th>
          <th>Pts</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="d in drivers" :key="d.driver.id" :class="{ mine: me?.claim?.driverId === d.driver.id }">
          <th class="driver"><span class="muted">{{ d.position }}</span> <RouterLink :to="`/drivers/${d.driver.id}`">{{ d.driver.name }}</RouterLink></th>
          <template v-for="race in view.races" :key="race.id">
            <td v-for="result in [d.results.find((r) => r.raceId === race.id)]" :key="race.id">
              <span
                v-if="result"
                class="result"
                :class="[unplaced(result) ? 'out' : result.position <= 3 ? `p${result.position}` : result.points > 0 ? 'points' : '', { fastest: result.fastestLap, dropped: d.droppedRaceIds.has(race.id) }]"
                :title="[`${result.points} points`, result.isDisqualified ? 'disqualified' : result.status === 'dnf' ? 'did not finish' : '', result.fastestLap ? 'fastest lap' : '', d.droppedRaceIds.has(race.id) ? 'does not count' : ''].filter(Boolean).join(', ')"
              >{{ unplaced(result) ?? result.position }}</span>
            </td>
          </template>
          <td class="total">{{ d.points }}<small v-if="d.lost > 0" title="Points that don't count">−{{ d.lost }}</small></td>
        </tr>
      </tbody>
    </table>
  </div>
  <ul class="legend small muted">
    <li><span class="result fastest">1</span> Fastest lap</li>
    <li v-if="hasDropped"><span class="result dropped">9</span> Dropped, so it doesn't count. The lost points are next to the total.</li>
  </ul>
</template>

<style scoped>
.scroll {
  overflow-x: auto;
}

table {
  width: 100%;
  white-space: nowrap;
  overflow-wrap: normal;
  border-collapse: collapse;
}

th,
td {
  padding: 0.35rem 0.3rem;
  text-align: center;
  border-top: 1px solid var(--line);
}

thead th {
  color: var(--muted);
  font-size: 0.78rem;
  border-top: 0;
}

thead a {
  display: grid;
  gap: 0.2rem;
  justify-items: center;
  color: inherit;
  text-decoration: none;
}

/* Stays in sight while scrolling. */
.driver {
  position: sticky;
  z-index: 1;
  left: 0;
  max-width: 9.5rem;
  padding-left: 1rem;
  overflow: hidden;
  font-weight: 600;
  text-align: left;
  text-overflow: ellipsis;
  background: var(--panel-solid);
}

.driver a {
  color: inherit;
  text-decoration: none;
}

.driver a:hover {
  text-decoration: underline;
}

.mine .driver {
  box-shadow: inset 3px 0 var(--lime);
}

.result {
  display: inline-grid;
  place-items: center;
  min-width: 2.3rem;
  height: 1.8rem;
  padding: 0 0.2rem;
  font-size: 0.9rem;
  font-weight: 600;
  border-radius: 0.3rem;
}

.p1 {
  color: #2e2003;
  background: var(--gold);
}

.p2 {
  color: #1c2427;
  background: #cfd8da;
}

.p3 {
  color: #2b1606;
  background: #d79a63;
}

.points {
  background: rgb(79 195 165 / 26%);
}

.out {
  color: var(--danger);
  font-size: 0.78rem;
  background: rgb(255 120 100 / 12%);
}

.fastest {
  box-shadow: 0 3px #a56bee;
}

/* A result that doesn't count: only the outline is left, crossed out. */
.dropped {
  color: var(--muted);
  text-decoration: line-through;
  text-decoration-thickness: 2px;
  background: none;
  border: 1px dashed currentcolor;
}

/* The lost points stand next to the total, so all totals stay below each other. */
.total {
  position: relative;
  min-width: 5.5rem;
  font-weight: 700;
}

.total > small {
  position: absolute;
  top: 50%;
  left: calc(50% + 1.2rem);
  color: var(--danger);
  font-weight: 500;
  translate: 0 -50%;
}

.legend {
  display: flex;
  flex-wrap: wrap;
  gap: 0.6rem 1.5rem;
  margin: 0;
  padding: 0.7rem 1rem;
  list-style: none;
  border-top: 1px solid var(--line);
}

.legend > li {
  display: flex;
  gap: 0.6rem;
  align-items: center;
}

.legend .result {
  flex: none;
}

.legend .fastest {
  background: var(--raised);
}
</style>

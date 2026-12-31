<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Team } from '../../shared/league'
import { normalize } from '../format'
import { useLeague } from '../store'
import FlagIcon from './FlagIcon.vue'
import TeamLogo from './TeamLogo.vue'

/** Chooses drivers of a race out of its result, so it's easy to see who was where. */
const chosen = defineModel<number[]>({ required: true })
const props = defineProps<{ raceId: number; /** Who is not in the list at all. */ exclude?: number[] }>()

const league = useLeague()
const search = ref('')

interface Row {
  id: number
  name: string
  flagCode: string | null
  /** Null for who is not in the result. */
  position: number | null
  team: Team | null
  sub: string
  badge?: string
  isInvestigated: boolean
  penalties: string
  /** What the search looks at. */
  text: string
}

const rows = computed(() => {
  const results = league.value.getResults(props.raceId)
  const entries = new Map(league.value.getSeason(league.value.races.get(props.raceId)!.seasonId)!.drivers.map((d) => [d.driver.id, d.entry]))
  const investigated = new Set(league.value.getReports(props.raceId).filter((r) => r.isDraft).flatMap((r) => r.drivers.map((d) => d.driverId)))

  const toRow = (id: number): Row => {
    const driver = league.value.drivers.get(id)!
    const result = results.find((r) => r.driverId === id)
    const entry = entries.get(id)
    const team = league.value.teams.get((result ? result.teamId : entry?.teamId) ?? 0) ?? null
    const number = entry?.driverNumber == null ? null : `#${entry.driverNumber}`
    return {
      id,
      name: driver.name,
      flagCode: driver.flagCode,
      position: result?.position ?? null,
      team,
      sub: [number, team?.name ?? 'Reserve driver'].filter(Boolean).join(' · '),
      badge: result?.isDisqualified ? 'DSQ' : result?.status === 'dnf' ? 'DNF' : undefined,
      isInvestigated: investigated.has(id),
      penalties: result?.penalties.map((p) => p.text).join(', ') ?? '',
      text: normalize([driver.name, driver.nickname, number, team?.name].filter(Boolean).join(' ')),
    }
  }

  const ids = new Set([...results.map((r) => r.driverId), ...entries.keys()])
  return [...ids].filter((id) => !props.exclude?.includes(id)).map(toRow)
})

const found = computed(() => {
  const words = normalize(search.value).split(/\s+/).filter(Boolean)
  return rows.value.filter((row) => words.every((word) => row.text.includes(word)))
})
const groups = computed(() => {
  const inResult = found.value.filter((r) => r.position !== null)
  const others = found.value.filter((r) => r.position === null)
  const hasResults = rows.value.some((r) => r.position !== null)
  return [
    { title: '', rows: inResult },
    { title: hasResults ? 'Not in the result' : 'There is no result yet, so this is everyone of the season', rows: others },
  ].filter((g) => g.rows.length > 0)
})
</script>

<template>
  <div class="picker">
    <input v-model="search" type="search" class="input" placeholder="Search by name, number or team" aria-label="Search drivers" autocomplete="off" @keydown.enter.prevent />
    <div class="list" role="group" aria-label="Drivers">
      <template v-for="group in groups" :key="group.title">
        <p v-if="group.title" class="title small">{{ group.title }}</p>
        <label v-for="row in group.rows" :key="row.id" :class="{ chosen: chosen.includes(row.id) }">
          <span v-if="row.position !== null" class="position">{{ row.position }}</span>
          <TeamLogo :team="row.team" size="2rem" />
          <span class="who">
            <span class="name">{{ row.name }}<FlagIcon v-if="row.flagCode" :code="row.flagCode" /></span>
            <span class="muted small">{{ row.sub }}</span>
            <span v-if="row.isInvestigated || row.penalties" class="note small">{{ [row.isInvestigated ? 'Already under investigation' : '', row.penalties].filter(Boolean).join(' · ') }}</span>
          </span>
          <span v-if="row.badge" class="badge out">{{ row.badge }}</span>
          <input v-model="chosen" type="checkbox" :value="row.id" />
        </label>
      </template>
      <p v-if="found.length === 0" class="empty">{{ rows.length === 0 ? 'There is nobody left to choose.' : 'Nobody found.' }}</p>
    </div>
  </div>
</template>

<style scoped>
.picker {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.6rem;
}

/* Always the same height, so nothing jumps while searching. Leaves room for the buttons of the window. */
.list {
  height: clamp(12rem, 92dvh - 29rem, 26rem);
  overflow-y: auto;
  background: #0c1d24;
  border-radius: 0.6rem;
}

label {
  display: flex;
  gap: 0.7rem;
  align-items: center;
  min-height: 3.1rem;
  padding: 0.35rem 0.9rem 0.35rem 0.6rem;
  cursor: pointer;
}

label + label {
  border-top: 1px solid var(--line);
}

label:hover {
  background: rgb(143 214 193 / 8%);
}

.chosen,
.chosen:hover {
  background: rgb(220 244 140 / 12%);
  box-shadow: inset 3px 0 var(--lime);
}

label > input {
  flex: none;
  width: 1.3rem;
  height: 1.3rem;
  accent-color: var(--teal);
}

.position {
  flex: none;
  width: 1.7rem;
  color: var(--muted);
  font: italic 800 1.35rem/1 var(--heavy);
  text-align: center;
}

.who {
  display: grid;
  flex: 1;
  min-width: 0;
  line-height: 1.25;
}

.name {
  display: flex;
  gap: 0.5rem;
  align-items: center;
  font-weight: 600;
}

.note {
  color: var(--gold);
}

.title {
  padding: 0.9rem 0.9rem 0.4rem;
  color: var(--muted);
  font-weight: 600;
}
</style>

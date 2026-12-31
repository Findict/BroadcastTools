<script setup lang="ts">
import { computed } from 'vue'
import type { SeasonView } from '../../shared/standings'
import { plural } from '../format'
import { me } from '../store'
import RankRow from './RankRow.vue'

const props = defineProps<{ view: SeasonView; type: 'drivers' | 'teams'; max?: number }>()

const hasStarted = computed(() => props.view.racesDone > 0)
const position = (n: number) => (hasStarted.value ? n : undefined)
const value = (n: number) => (hasStarted.value ? n : undefined)

const drivers = computed(() => props.view.drivers.slice(0, props.max))
const teams = computed(() => props.view.teams.slice(0, props.max))
</script>

<template>
  <template v-if="type === 'drivers'">
    <RankRow
      v-for="d in drivers"
      :key="d.driver.id"
      :position="position(d.position)"
      :team="d.team"
      :name="d.driver.name"
      :flag-code="d.driver.flagCode"
      :sub="[d.entry.driverNumber === null ? null : `#${d.entry.driverNumber}`, d.team?.name ?? 'Reserve driver'].filter(Boolean).join(' · ')"
      :value="value(d.points)"
      value-label="pts"
      :to="`/drivers/${d.driver.id}`"
      :is-mine="me?.claim?.driverId === d.driver.id"
    />
    <p v-if="drivers.length === 0" class="empty">Nobody has signed up yet.</p>
  </template>
  <template v-else>
    <RankRow
      v-for="t in teams"
      :key="t.team.id"
      :position="position(t.position)"
      :team="t.team"
      :name="t.team.name"
      :flag-code="t.team.flagCode"
      :sub="t.drivers.map((d) => d.name).join(', ') || plural(0, 'driver')"
      :value="value(t.points)"
      value-label="pts"
    />
    <p v-if="teams.length === 0" class="empty">No teams yet.</p>
  </template>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { ScoredResult } from '../../shared/standings'
import { seasonName } from '../format'
import { me, useLeague } from '../store'
import RankRow from './RankRow.vue'
import ResultNote from './ResultNote.vue'

/** A result: of a driver on the page of a race, or of a race on the page of a driver. */
const props = defineProps<{ result: ScoredResult; showRace?: boolean; showSeason?: boolean }>()

const league = useLeague()
const driver = computed(() => league.value.drivers.get(props.result.driverId)!)
const team = computed(() => (props.result.teamId === null ? null : (league.value.teams.get(props.result.teamId) ?? null)))
</script>

<template>
  <RankRow
    :position="result.position"
    :team="team"
    :name="showRace ? result.race.title : driver.name"
    :flag-code="showRace ? result.race.flagCode : driver.flagCode"
    :sub="[showSeason ? seasonName(league.getSeason(result.race.seasonId)!.season) : null, team?.name ?? 'Reserve driver'].filter(Boolean).join(' · ')"
    :value="result.points"
    value-label="pts"
    :to="showRace ? `/races/${result.raceId}` : `/drivers/${driver.id}`"
    :is-mine="!showRace && me?.claim?.driverId === driver.id"
  >
    <span v-if="result.fastestLap" class="badge fastest" title="Fastest lap">FL</span>
    <span v-if="result.isDisqualified" class="badge out" title="Disqualified">DSQ</span>
    <span v-else-if="result.status === 'dnf'" class="badge out" title="Did not finish">DNF</span>
    <template v-if="result.isInvestigated || result.penalties.length > 0" #note><ResultNote :result="result" :name="driver.name" /></template>
  </RankRow>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import type { ScoringTable } from '../../../shared/league'
import AppIcon from '../../components/AppIcon.vue'
import RankRow from '../../components/RankRow.vue'
import ScoringDialog from '../../components/ScoringDialog.vue'
import { plural } from '../../format'
import { useLeague } from '../../store'

const league = useLeague()
const table = ref<ScoringTable | null>()

const races = (id: number) => league.value.data.races.filter((r) => r.scoringTableId === id).length
</script>

<template>
  <div class="page">
    <div class="spread">
      <div>
        <p class="crumb"><RouterLink to="/manage">Manage</RouterLink></p>
        <h1>Scoring tables</h1>
      </div>
      <button class="button" @click="table = null"><AppIcon name="plus" />New table</button>
    </div>
    <section class="panel">
      <RankRow v-for="t in league.data.scoringTables" :key="t.id" :name="t.name" :sub="`${t.points.join(' – ') || 'No points'}${t.fastestLapPoints > 0 ? `, and ${t.fastestLapPoints} for the fastest lap` : ''} · ${plural(races(t.id), 'race')}`">
        <button class="button" @click="table = t">Edit</button>
      </RankRow>
    </section>
    <ScoringDialog v-if="table !== undefined" :table="table" :races="table ? races(table.id) : 0" @close="table = undefined" />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { getRecords } from '../../shared/records'
import DriverTabs from '../components/DriverTabs.vue'
import RankRow from '../components/RankRow.vue'
import RecordDialog from '../components/RecordDialog.vue'
import { seasonName } from '../format'
import { me, useLeague } from '../store'

const SHOWN = 5

const league = useLeague()
const records = computed(() => getRecords(league.value, (id) => seasonName(league.value.getSeason(id)!.season)))
/** The one of which the whole list is open. */
const open = ref<string>()
const openRecord = computed(() => records.value.find((r) => r.key === open.value))
</script>

<template>
  <div class="page">
    <div>
      <h1>Records</h1>
      <p class="muted">The best of all seasons.</p>
    </div>
    <DriverTabs />

    <div class="lists">
      <section v-for="record in records" :key="record.key" class="panel">
        <h2>{{ record.title }}</h2>
        <RankRow
          v-for="row in record.rows.slice(0, SHOWN)"
          :key="row.driver.id"
          :position="row.position"
          :name="row.driver.name"
          :flag-code="row.driver.flagCode"
          :sub="row.detail"
          :value="row.value"
          :to="`/drivers/${row.driver.id}`"
          :is-mine="me?.claim?.driverId === row.driver.id"
        />
        <p v-if="record.rows.length > SHOWN" class="all"><button type="button" class="button" :aria-label="`${record.title}: show all ${record.rows.length} drivers`" @click="open = record.key">Show all {{ record.rows.length }}</button></p>
        <p v-if="record.rows.length === 0" class="empty">Nobody yet.</p>
      </section>
    </div>
    <RecordDialog v-if="openRecord" :record="openRecord" @close="open = undefined" />
  </div>
</template>

<style scoped>
.lists {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(20rem, 100%), 1fr));
  gap: 1.5rem;
}

.all {
  padding: 0.7rem 1rem;
  border-top: 1px solid var(--line);
}
</style>

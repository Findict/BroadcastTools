<script setup lang="ts">
import { computed } from 'vue'
import { getRecords } from '../../shared/records'
import DriverTabs from '../components/DriverTabs.vue'
import RankRow from '../components/RankRow.vue'
import { plural, seasonName } from '../format'
import { me, useLeague } from '../store'

const league = useLeague()
const records = computed(() => getRecords(league.value, (id) => seasonName(league.value.getSeason(id)!.season)))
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
          v-for="row in record.rows"
          :key="row.driver.id"
          :position="row.position"
          :name="row.driver.name"
          :flag-code="row.driver.flagCode"
          :sub="row.detail"
          :value="row.value"
          :to="`/drivers/${row.driver.id}`"
          :is-mine="me?.claim?.driverId === row.driver.id"
        />
        <p v-if="record.others > 0" class="empty small">{{ plural(record.others, 'other') }} also {{ record.others === 1 ? 'has' : 'have' }} {{ record.rows.at(-1)!.value }}.</p>
        <p v-if="record.rows.length === 0" class="empty">Nobody yet.</p>
      </section>
    </div>
  </div>
</template>

<style scoped>
.lists {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(20rem, 100%), 1fr));
  gap: 1.5rem;
}

.empty.small {
  padding-block: 0.7rem;
  border-top: 1px solid var(--line);
}
</style>

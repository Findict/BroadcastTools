<script setup lang="ts">
import { computed, ref } from 'vue'
import type { RecordList } from '../../shared/records'
import { normalize } from '../format'
import { me } from '../store'
import AppDialog from './AppDialog.vue'
import RankRow from './RankRow.vue'

/** Everyone who is in the list of a record, and not only the best. */
const props = defineProps<{ record: RecordList }>()
const emit = defineEmits<{ close: [] }>()

const search = ref('')
const found = computed(() => props.record.rows.filter((row) => normalize(`${row.driver.name} ${row.driver.nickname ?? ''}`).includes(normalize(search.value.trim()))))
</script>

<template>
  <AppDialog :title="record.title" @close="emit('close')">
    <input v-model="search" type="search" class="input" placeholder="Search a driver" aria-label="Search a driver" autocomplete="off" />
    <div class="list">
      <RankRow
        v-for="row in found"
        :key="row.driver.id"
        :position="row.position"
        :name="row.driver.name"
        :flag-code="row.driver.flagCode"
        :sub="row.detail"
        :value="row.value"
        :to="`/drivers/${row.driver.id}`"
        :is-mine="me?.claim?.driverId === row.driver.id"
      />
      <p v-if="found.length === 0" class="empty">Nobody found.</p>
    </div>
  </AppDialog>
</template>

<style scoped>
/* Always the same height, so nothing jumps while searching. */
.list {
  height: min(38rem, 65dvh);
  overflow-y: auto;
  background: #0c1d24;
  border-radius: 0.6rem;
}

.list > :first-child {
  border-top: 0;
}
</style>

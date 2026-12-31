<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Driver } from '../../shared/league'
import { plural } from '../format'
import { useLeague } from '../store'
import RankRow from './RankRow.vue'

/** Finds one driver out of all of them. */
const props = defineProps<{ label: string; button: string; exclude: Iterable<number>; isBusy?: boolean }>()
const emit = defineEmits<{ pick: [driver: Driver] }>()

const MAX = 8

const league = useLeague()
const search = ref('')
const normalize = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

const found = computed(() => {
  const wanted = normalize(search.value.trim())
  if (wanted === '') return []
  const excluded = new Set(props.exclude)
  return league.value.data.drivers.filter((d) => !excluded.has(d.id) && normalize(`${d.name} ${d.nickname ?? ''}`).includes(wanted))
})

function pick(driver: Driver) {
  search.value = ''
  emit('pick', driver)
}
</script>

<template>
  <div class="stack">
    <label class="field"><span>{{ label }}</span><input v-model="search" type="search" class="input" placeholder="Type a name" autocomplete="off" @keydown.enter.prevent /></label>
    <div v-if="search.trim() !== ''" class="found">
      <RankRow v-for="driver in found.slice(0, MAX)" :key="driver.id" :name="driver.name" :flag-code="driver.flagCode" :sub="plural(league.getCareer(driver.id)!.results.length, 'race')">
        <template #actions><button type="button" class="button" :disabled="isBusy" @click="pick(driver)">{{ button }}</button></template>
      </RankRow>
      <p v-if="found.length > MAX" class="empty">And {{ found.length - MAX }} more. Type a bit more of the name.</p>
      <p v-if="found.length === 0" class="empty">Nobody found with that name, or they are already taken.</p>
    </div>
  </div>
</template>

<style scoped>
.found {
  background: #0c1d24;
  border-radius: 0.6rem;
}
</style>

<script setup lang="ts">
import { ref, watch } from 'vue'
import type { Driver } from '../../shared/league'
import { call } from '../api'
import { save } from '../store'
import FlagSelect from './FlagSelect.vue'

/** Lets drivers change their own nationality. Nobody has to approve that. */
const props = defineProps<{ driver: Driver }>()

const flagCode = ref(props.driver.flagCode)
const isBusy = ref(false)
watch(() => props.driver.flagCode, (code) => (flagCode.value = code))

async function submit() {
  isBusy.value = true
  await save(() => call('PUT', '/me/flag', { flagCode: flagCode.value }), 'Your nationality is saved')
  isBusy.value = false
}
</script>

<template>
  <form class="row" @submit.prevent="submit">
    <FlagSelect v-model="flagCode" label="Nationality" class="nationality" />
    <button v-if="flagCode !== driver.flagCode" class="button primary" :disabled="isBusy">Save</button>
  </form>
</template>

<style scoped>
.row {
  align-items: end;
}

.nationality {
  flex: 0 1 20rem;
}
</style>

<script setup lang="ts">
import { reactive } from 'vue'
import type { Driver } from '../../shared/league'
import type { SeasonView } from '../../shared/standings'
import { call } from '../api'
import FormDialog from './FormDialog.vue'

/** The number and team of a driver in one season. */
const props = defineProps<{ view: SeasonView; driver: Driver }>()
const emit = defineEmits<{ close: [] }>()

const entry = props.view.drivers.find((d) => d.driver.id === props.driver.id)?.entry
const form = reactive({ driverNumber: (entry?.driverNumber ?? null) as number | '' | null, teamId: entry?.teamId ?? null })
const path = `/seasons/${props.view.season.id}/drivers/${props.driver.id}`
</script>

<template>
  <FormDialog
    :title="driver.name"
    :submit="() => call('PUT', path, { driverNumber: form.driverNumber === '' ? null : form.driverNumber, teamId: form.teamId })"
    :remove="entry ? () => call('DELETE', path) : undefined"
    remove-text="Remove from season"
    remove-question="Are you sure? They stay in the list of all drivers."
    @close="emit('close')"
  >
    <div class="fields">
      <label class="field">
        <span>Team</span>
        <select v-model="form.teamId" class="input">
          <option :value="null">Reserve driver</option>
          <option v-for="t in [...view.teams].sort((a, b) => a.team.name.localeCompare(b.team.name))" :key="t.team.id" :value="t.team.id">{{ t.team.name }}</option>
        </select>
      </label>
      <label class="field"><span>Number</span><input v-model.number="form.driverNumber" class="input" type="number" inputmode="numeric" min="0" max="9999" /></label>
    </div>
  </FormDialog>
</template>

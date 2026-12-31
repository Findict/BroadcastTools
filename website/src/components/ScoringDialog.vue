<script setup lang="ts">
import { reactive } from 'vue'
import type { ScoringTable } from '../../shared/league'
import { call } from '../api'
import { plural } from '../format'
import FormDialog from './FormDialog.vue'

const props = defineProps<{ table: ScoringTable | null; races: number }>()
const emit = defineEmits<{ close: [] }>()

const form = reactive({ name: props.table?.name ?? '', fastestLapPoints: props.table?.fastestLapPoints ?? 0, points: [...(props.table?.points ?? [10, 8, 6, 5, 4, 3, 2, 1])] })

const submit = () => call(props.table ? 'PUT' : 'POST', props.table ? `/scoring-tables/${props.table.id}` : '/scoring-tables', form)
</script>

<template>
  <FormDialog :title="table ? 'Edit scoring table' : 'New scoring table'" :submit="submit" :remove="table && races === 0 ? () => call('DELETE', `/scoring-tables/${table!.id}`) : undefined" @close="emit('close')">
    <p v-if="races > 0" class="muted">{{ plural(races, 'race') }} {{ races === 1 ? 'uses' : 'use' }} this table. A change also changes those standings.</p>
    <div class="fields">
      <label class="field"><span>Name</span><input v-model="form.name" class="input" required maxlength="100" autocomplete="off" /></label>
      <label class="field"><span>Points for the fastest lap</span><input v-model.number="form.fastestLapPoints" class="input" type="number" inputmode="numeric" min="0" max="1000" required /></label>
    </div>
    <div class="points">
      <label v-for="(_, index) in form.points" :key="index" class="field"><span>P{{ index + 1 }}</span><input v-model.number="form.points[index]" class="input" type="number" inputmode="numeric" min="0" max="10000" required /></label>
    </div>
    <div class="row">
      <button type="button" class="button" :disabled="form.points.length >= 100" @click="form.points.push(0)">Add a position</button>
      <button type="button" class="button" :disabled="form.points.length === 0" @click="form.points.pop()">Remove the last</button>
    </div>
  </FormDialog>
</template>

<style scoped>
.points {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(4.5rem, 1fr));
  gap: 0.75rem;
}
</style>

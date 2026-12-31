<script setup lang="ts">
import { reactive } from 'vue'
import { useRouter } from 'vue-router'
import type { Season } from '../../shared/league'
import { call } from '../api'
import FormDialog from './FormDialog.vue'
import LogoPicker from './LogoPicker.vue'

const props = defineProps<{ season: Season | null }>()
const emit = defineEmits<{ close: []; added: [id: number] }>()

const router = useRouter()
const form = reactive({ title: props.season?.title ?? '', shortName: props.season?.shortName ?? '', droppedRaces: props.season?.droppedRaces ?? 0, logoId: props.season?.logoId ?? null })

async function submit() {
  if (props.season) return call('PUT', `/seasons/${props.season.id}`, form)
  emit('added', (await call<{ id: number }>('POST', '/seasons', form)).id)
}
</script>

<template>
  <FormDialog
    :title="season ? 'Edit season' : 'New season'"
    :submit="submit"
    :remove="season ? () => call('DELETE', `/seasons/${season!.id}`) : undefined"
    remove-question="Are you sure? Its races, teams and list of drivers go with it. This can't be undone."
    @removed="router.replace('/manage')"
    @close="emit('close')"
  >
    <div class="fields">
      <label class="field wide"><span>Title</span><input v-model="form.title" class="input" required maxlength="100" placeholder="Grand Prix Classics Season 10" autocomplete="off" /></label>
      <label class="field"><span>Short name</span><input v-model="form.shortName" class="input" maxlength="20" placeholder="GPC S10" autocomplete="off" /></label>
      <label class="field"><span>Results that don't count</span><input v-model.number="form.droppedRaces" class="input" type="number" inputmode="numeric" min="0" max="50" required /></label>
      <LogoPicker v-model="form.logoId" />
    </div>
  </FormDialog>
</template>

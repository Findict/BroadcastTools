<script setup lang="ts">
import { reactive } from 'vue'
import { useRouter } from 'vue-router'
import type { Driver } from '../../shared/league'
import { call } from '../api'
import FlagSelect from './FlagSelect.vue'
import FormDialog from './FormDialog.vue'

const props = defineProps<{ driver: Driver | null }>()
const emit = defineEmits<{ close: []; added: [id: number] }>()

const router = useRouter()
const form = reactive({ name: props.driver?.name ?? '', nickname: props.driver?.nickname ?? '', flagCode: props.driver?.flagCode ?? null })

async function submit() {
  if (props.driver) return call('PUT', `/drivers/${props.driver.id}`, form)
  emit('added', (await call<{ id: number }>('POST', '/drivers', form)).id)
}
</script>

<template>
  <FormDialog
    :title="driver ? 'Edit driver' : 'New driver'"
    :submit="submit"
    :remove="driver ? () => call('DELETE', `/drivers/${driver!.id}`) : undefined"
    @removed="router.replace('/drivers')"
    @close="emit('close')"
  >
    <div class="fields">
      <label class="field wide"><span>Name</span><input v-model="form.name" class="input" required maxlength="100" autocomplete="off" /></label>
      <label class="field"><span>Nickname</span><input v-model="form.nickname" class="input" maxlength="100" autocomplete="off" /></label>
      <FlagSelect v-model="form.flagCode" />
    </div>
  </FormDialog>
</template>

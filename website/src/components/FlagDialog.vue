<script setup lang="ts">
import { ref } from 'vue'
import { MAX_FLAG_REASON } from '../../shared/stories'
import { call } from '../api'
import { loadMe } from '../store'
import FormDialog from './FormDialog.vue'

/** For editors, to tell the admins that something is wrong with the race report of a driver. */
const props = defineProps<{ id: number }>()
const emit = defineEmits<{ close: [] }>()

const reason = ref('')

async function submit() {
  await call('PUT', `/stories/${props.id}/flag`, { reason: reason.value })
  await loadMe()
}
</script>

<template>
  <FormDialog title="Flag this report" button="Flag" :submit="submit" @close="emit('close')">
    <p>The report leaves the site until an admin has looked at it. From now on, this driver needs approval for every report.</p>
    <label class="field"><span>What is wrong with it? Only admins and editors see this.</span><textarea v-model="reason" class="input" rows="3" :maxlength="MAX_FLAG_REASON" /></label>
  </FormDialog>
</template>

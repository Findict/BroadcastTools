<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import type { Driver, DriverRequest } from '../../shared/league'
import { call } from '../api'
import { normalize } from '../format'
import { loadLeague, loadMe, me, showMessage, useLeague } from '../store'
import FlagIcon from './FlagIcon.vue'
import FlagSelect from './FlagSelect.vue'

/** Lets someone who never raced here ask for a driver profile, which an admin has to approve. */
const props = defineProps<{ request: DriverRequest | null }>()
const emit = defineEmits<{ cancel: []; pick: [driver: Driver] }>()

const league = useLeague()
const isEditing = ref(props.request === null)
const isBusy = ref(false)
const form = reactive<{ name: string; flagCode: string | null }>(props.request ? { ...props.request } : { name: me.value!.name.slice(0, 40), flagCode: null })
const existing = computed(() => league.value.data.drivers.find((d) => normalize(d.name) === normalize(form.name.trim())))

async function run(method: 'PUT' | 'DELETE', message: string) {
  isBusy.value = true
  try {
    await call(method, '/me/new-driver', method === 'PUT' ? form : undefined)
    showMessage(message)
    isEditing.value = false
  } catch (error) {
    showMessage((error as Error).message, true)
  }
  // An admin can have approved it in the meantime, and then there is a new driver.
  await loadLeague()
  await loadMe()
  isBusy.value = false
}

function cancel() {
  if (props.request) isEditing.value = false
  else emit('cancel')
}
</script>

<template>
  <form v-if="isEditing" class="stack" @submit.prevent="run('PUT', 'Sent! An admin will look at it.')">
    <div class="fields">
      <label class="field"><span>Display name</span><input v-model="form.name" class="input" required maxlength="40" autocomplete="off" /></label>
      <FlagSelect v-model="form.flagCode" label="Nationality" empty="Choose one" />
    </div>
    <p v-if="existing" class="row">
      <span>There already is a driver called <strong>{{ existing.name }}</strong>. Is that you?</span>
      <button type="button" class="button" :disabled="isBusy" @click="emit('pick', existing)">Yes, that's me</button>
    </p>
    <p v-else class="muted small">Use the name that you race with. An admin has to approve it, and then you are on the site as a driver.</p>
    <div class="row">
      <button class="button primary" :disabled="isBusy || !form.flagCode || existing !== undefined">Send request</button>
      <button type="button" class="button" @click="cancel">Cancel</button>
    </div>
  </form>
  <div v-else-if="request" class="stack">
    <p class="row"><FlagIcon :code="request.flagCode" class="flag" /><strong>{{ request.name }}</strong><span class="badge">Waiting for approval</span></p>
    <p class="muted">You asked for a new driver profile. Once an admin approves it, you are on the site as a driver.</p>
    <div class="row">
      <button class="button" :disabled="isBusy" @click="isEditing = true">Change request</button>
      <button class="button" :disabled="isBusy" @click="run('DELETE', 'Your request is withdrawn')">Withdraw</button>
    </div>
  </div>
</template>

<style scoped>
.flag {
  font-size: 1.5rem;
}
</style>

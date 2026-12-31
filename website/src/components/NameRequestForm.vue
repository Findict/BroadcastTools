<script setup lang="ts">
import { reactive, ref } from 'vue'
import type { Driver, NameRequest } from '../../shared/league'
import { call } from '../api'
import { loadMe, showMessage } from '../store'

/** Lets drivers ask for other names on their own profile, which an admin has to approve. */
const props = defineProps<{ driver: Driver; request: NameRequest | null }>()

const isEditing = ref(false)
const isBusy = ref(false)
const form = reactive({ name: '', nickname: '' })

function edit() {
  const { name, nickname } = props.request ?? props.driver
  Object.assign(form, { name, nickname: nickname ?? '' })
  isEditing.value = true
}

async function run(action: () => Promise<unknown>, message: string) {
  isBusy.value = true
  try {
    await action()
    showMessage(message)
    isEditing.value = false
  } catch (error) {
    showMessage((error as Error).message, true)
  }
  await loadMe()
  isBusy.value = false
}

const submit = () => run(() => call('PUT', '/me/names', form), 'Sent! An admin will look at it.')
const withdraw = () => run(() => call('DELETE', '/me/names'), 'Your request is withdrawn')
</script>

<template>
  <form v-if="isEditing" class="stack" @submit.prevent="submit">
    <div class="fields">
      <label class="field"><span>Display name</span><input v-model="form.name" class="input" required maxlength="40" autocomplete="off" /></label>
      <label class="field"><span>Nickname</span><input v-model="form.nickname" class="input" maxlength="40" placeholder="None" autocomplete="off" /></label>
    </div>
    <p class="muted small">The site shows your new names once an admin approves them.</p>
    <div class="row">
      <button class="button primary" :disabled="isBusy">Send request</button>
      <button type="button" class="button" @click="isEditing = false">Cancel</button>
    </div>
  </form>
  <div v-else-if="request" class="stack">
    <p>You asked to be shown as <strong>{{ request.name }}</strong>, <template v-if="request.nickname">with nickname <strong>{{ request.nickname }}</strong></template><template v-else>without a nickname</template>. An admin still has to approve it.</p>
    <div class="row">
      <button class="button" :disabled="isBusy" @click="edit">Change request</button>
      <button class="button" :disabled="isBusy" @click="withdraw">Withdraw</button>
    </div>
  </div>
  <p v-else class="row">
    <span class="muted">Nickname: {{ driver.nickname ?? 'none' }}</span>
    <button class="button" @click="edit">Change my names</button>
  </p>
</template>

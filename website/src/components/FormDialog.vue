<script setup lang="ts">
import { ref } from 'vue'
import { save } from '../store'
import AppDialog from './AppDialog.vue'

/** A window with a form. Closes by itself when the server accepted the change. */
const props = defineProps<{
  title: string
  /** The text of the button. */
  button?: string
  /** When it takes something away. */
  isDanger?: boolean
  /** What to say when it is done. */
  message?: string
  /** While something that is needed is still missing. */
  isDisabled?: boolean
  submit: () => Promise<unknown>
  /** Leave out when it can't be deleted. */
  remove?: () => Promise<unknown>
  removeText?: string
  /** What to ask before deleting. */
  removeQuestion?: string
}>()
const emit = defineEmits<{ close: []; removed: [] }>()

const isBusy = ref(false)
const isAsking = ref(false)
/** Shown in here, as messages elsewhere on the page are behind this window. */
const error = ref<string>()

async function run(action: () => Promise<unknown>, message: string) {
  isBusy.value = true
  error.value = undefined
  const isDone = await save(action, message, (text) => (error.value = text))
  isBusy.value = false
  isAsking.value = false
  return isDone
}

async function onSubmit() {
  if (await run(props.submit, props.message ?? 'Saved')) emit('close')
}

async function onRemove() {
  if (await run(props.remove!, 'Done')) {
    emit('removed')
    emit('close')
  }
}
</script>

<template>
  <AppDialog :title="title" @close="emit('close')">
    <form @submit.prevent="onSubmit">
      <slot />
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <div v-if="isAsking" class="question stack">
        <p>{{ removeQuestion ?? 'Are you sure? This can\'t be undone.' }}</p>
        <div class="row">
          <button type="button" class="button danger" :disabled="isBusy" @click="onRemove">Yes, {{ (removeText ?? 'Delete').toLowerCase() }}</button>
          <button type="button" class="button" :disabled="isBusy" @click="isAsking = false">No</button>
        </div>
      </div>
      <div v-else class="spread">
        <button v-if="remove" type="button" class="button danger" :disabled="isBusy" @click="isAsking = true">{{ removeText ?? 'Delete' }}</button>
        <slot v-else name="other"><span /></slot>
        <button class="button" :class="isDanger ? 'danger' : 'primary'" :disabled="isBusy || isDisabled">{{ button ?? 'Save' }}</button>
      </div>
    </form>
  </AppDialog>
</template>

<style scoped>
form {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1.25rem;
}

.question {
  padding: 1rem;
  background: rgb(255 120 100 / 10%);
  border-radius: 0.6rem;
}

.error {
  padding: 0.7rem 1rem;
  color: #3d0a04;
  font-weight: 600;
  background: #ffb4aa;
  border-radius: 0.6rem;
}
</style>

<script setup lang="ts">
import { onMounted, ref, useTemplateRef } from 'vue'
import { save } from '../store'
import AppIcon from './AppIcon.vue'

/** A window with a form. Closes by itself when the server accepted the change. */
const props = defineProps<{
  title: string
  submit: () => Promise<unknown>
  /** Leave out when it can't be deleted. */
  remove?: () => Promise<unknown>
  removeText?: string
  /** What to ask before deleting. */
  removeQuestion?: string
}>()
const emit = defineEmits<{ close: []; removed: [] }>()

const dialog = useTemplateRef('dialog')
const isBusy = ref(false)
const isAsking = ref(false)
/** Shown in here, as messages elsewhere on the page are behind this window. */
const error = ref<string>()

onMounted(() => dialog.value!.showModal())

async function run(action: () => Promise<unknown>, message: string) {
  isBusy.value = true
  error.value = undefined
  const isDone = await save(action, message, (text) => (error.value = text))
  isBusy.value = false
  isAsking.value = false
  return isDone
}

async function onSubmit() {
  if (await run(props.submit, 'Saved')) emit('close')
}

async function onRemove() {
  if (await run(props.remove!, 'Done')) {
    emit('removed')
    emit('close')
  }
}
</script>

<template>
  <Teleport to="body">
    <dialog ref="dialog" :aria-label="title" @close="emit('close')">
      <form method="dialog" @submit.prevent="onSubmit">
        <div class="spread">
          <h2>{{ title }}</h2>
          <button type="button" class="button square" aria-label="Close" @click="emit('close')"><AppIcon name="close" /></button>
        </div>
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
          <span v-else />
          <button class="button primary" :disabled="isBusy">Save</button>
        </div>
      </form>
    </dialog>
  </Teleport>
</template>

<style scoped>
dialog {
  width: min(36rem, 100%);
  max-width: none;
  max-height: 92dvh;
  padding: 0;
  overflow: auto;
  color: var(--text);
  background: var(--panel-solid);
  border: 1px solid var(--line);
  border-radius: 1rem;
}

dialog::backdrop {
  background: rgb(3 9 12 / 75%);
}

form {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1.25rem;
  padding: 1.25rem;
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

/* From the bottom of the screen on a phone, close to the thumb. */
@media (max-width: 40rem) {
  dialog {
    margin: auto 0 0;
    padding-bottom: env(safe-area-inset-bottom);
    border-radius: 1rem 1rem 0 0;
  }
}
</style>

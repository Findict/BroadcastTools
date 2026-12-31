<script setup lang="ts">
import { onMounted, useTemplateRef } from 'vue'
import AppIcon from './AppIcon.vue'

/** The frame of every window. */
defineProps<{ title: string }>()
const emit = defineEmits<{ close: [] }>()

const dialog = useTemplateRef('dialog')
onMounted(() => dialog.value!.showModal())
</script>

<template>
  <Teleport to="body">
    <dialog ref="dialog" :aria-label="title" @close="emit('close')">
      <div class="content">
        <div class="spread">
          <h2>{{ title }}</h2>
          <button type="button" class="button square" aria-label="Close" @click="emit('close')"><AppIcon name="close" /></button>
        </div>
        <slot />
      </div>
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

.content > .spread:first-child {
  flex-wrap: nowrap;
  align-items: start;
}

.content {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1.25rem;
  padding: 1.25rem;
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

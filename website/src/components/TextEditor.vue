<script setup lang="ts">
import { nextTick, ref, useTemplateRef } from 'vue'
import RichText from './RichText.vue'

/** For writing a text with simple formatting, without having to know how that is written. */
defineProps<{ label: string; maxlength: number; rows?: number }>()
const text = defineModel<string>({ required: true })

const isPreview = ref(false)
const area = useTemplateRef('area')

async function put(change: (selected: string) => { value: string; select: [number, number] }) {
  const { selectionStart: start, selectionEnd: end } = area.value!
  const { value, select } = change(text.value.slice(start, end))
  text.value = text.value.slice(0, start) + value + text.value.slice(end)
  await nextTick()
  area.value!.focus()
  area.value!.setSelectionRange(start + select[0], start + select[1])
}

const around = (mark: string, example: string) => put((selected) => {
  const inside = selected || example
  return { value: mark + inside + mark, select: [mark.length, mark.length + inside.length] }
})

/** The link itself is selected afterwards, as that still has to be filled in. */
const link = () => put((selected) => {
  const start = `[${selected || 'text'}](`
  return { value: `${start}https://)`, select: [start.length, start.length + 8] }
})

async function start(mark: string) {
  const { selectionStart, selectionEnd } = area.value!
  const from = text.value.lastIndexOf('\n', selectionStart - 1) + 1
  const lines = text.value.slice(from, selectionEnd).split('\n').map((line) => mark + line).join('\n')
  text.value = text.value.slice(0, from) + lines + text.value.slice(selectionEnd)
  await nextTick()
  area.value!.focus()
  area.value!.setSelectionRange(from + lines.length, from + lines.length)
}

const tools = [
  { text: 'B', name: 'Bold', action: () => around('**', 'bold') },
  { text: 'I', name: 'Italic', action: () => around('*', 'italic') },
  { text: 'Link', name: 'Link', action: link },
  { text: 'Heading', name: 'Heading', action: () => start('## ') },
  { text: 'List', name: 'List', action: () => start('- ') },
]
</script>

<template>
  <div class="field">
    <div class="spread">
      <div class="tools" role="toolbar" aria-label="Formatting">
        <button v-for="tool in tools" :key="tool.name" type="button" :class="tool.name.toLowerCase()" :aria-label="tool.name" :title="tool.name" :disabled="isPreview" @click="tool.action">{{ tool.text }}</button>
      </div>
      <button type="button" class="text-button" :aria-pressed="isPreview" @click="isPreview = !isPreview">{{ isPreview ? 'Keep writing' : 'Preview' }}</button>
    </div>
    <div v-if="isPreview" class="preview input">
      <RichText v-if="text.trim()" :text="text" />
      <p v-else class="muted">Nothing here yet.</p>
    </div>
    <textarea v-show="!isPreview" ref="area" v-model="text" class="input" :aria-label="label" :rows="rows ?? 14" :maxlength="maxlength" />
  </div>
</template>

<style scoped>
.tools {
  display: flex;
  gap: 0.35rem;
}

.tools > button {
  min-width: 2.75rem;
  min-height: 2.5rem;
  padding: 0 0.6rem;
  color: var(--text);
  font: inherit;
  cursor: pointer;
  background: var(--raised);
  border: 1px solid var(--line);
  border-radius: 0.4rem;
}

.tools > button:hover {
  border-color: var(--teal);
}

.tools > button:disabled {
  cursor: default;
  opacity: 0.5;
}

.tools > .bold {
  font-weight: 800;
}

.tools > .italic {
  font-style: italic;
}

.preview {
  height: auto;
  min-height: 12rem;
}
</style>

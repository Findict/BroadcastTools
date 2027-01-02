<script setup lang="ts">
import { computed, ref } from 'vue'
import { channelEvents, type ChannelEvent, type DiscordServer } from '../../shared/messages'
import { call } from '../api'
import { eventNames, sendTestMessage } from '../messages'
import FormDialog from './FormDialog.vue'

/** In which channels of one server the bot posts. */
const props = defineProps<{ server: DiscordServer }>()
const emit = defineEmits<{ saved: []; close: [] }>()

const explanations: Record<ChannelEvent, string> = {
  article: 'When an article is published.',
  results: 'When the results of a race go online, up to two weeks after it.',
  report: 'When a steward report is published, so not while it is under investigation.',
}

const chosen = ref({ ...props.server.chosen })
const isChanged = computed(() => channelEvents.some((e) => chosen.value[e] !== props.server.chosen[e]))
const isKnown = (id: string) => props.server.channels.some((c) => c.id === id)

const isBusy = ref(false)
/** In here, as messages elsewhere on the page are behind this window. */
const answer = ref<{ event: ChannelEvent; text: string }>()

async function submit() {
  await call('PUT', `/discord/servers/${props.server.id}`, { channels: chosen.value })
  emit('saved')
}

async function test(event: ChannelEvent) {
  isBusy.value = true
  answer.value = undefined
  let text = 'Sent, have a look in Discord.'
  try {
    await sendTestMessage(event, chosen.value[event]!)
  } catch (e) {
    text = (e as Error).message
  }
  answer.value = { event, text }
  isBusy.value = false
}
</script>

<template>
  <FormDialog :title="server.name" :submit="submit" :is-disabled="isBusy || !isChanged" @close="emit('close')">
    <p class="muted">Each of these is posted once, the first time. Changes are never posted.</p>
    <div v-for="event in channelEvents" :key="event" class="event">
      <label class="field">
        <span>{{ eventNames[event] }}</span>
        <select v-model="chosen[event]" class="input" @change="answer = undefined">
          <option :value="null">Off, don't post this</option>
          <option v-if="server.chosen[event] && !isKnown(server.chosen[event])" :value="server.chosen[event]">A channel that the bot can't find</option>
          <option v-for="c in server.channels" :key="c.id" :value="c.id">#{{ c.name }}</option>
        </select>
      </label>
      <button type="button" class="button" :disabled="isBusy || !chosen[event]" :aria-label="`Send a test message: ${eventNames[event]}`" @click="test(event)">Test</button>
      <p class="small muted">{{ explanations[event] }}</p>
      <p v-if="answer?.event === event" class="small" role="status">{{ answer.text }}</p>
    </div>
  </FormDialog>
</template>

<style scoped>
.event {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 0.35rem 0.6rem;
  align-items: end;
}

.event > p {
  grid-column: 1 / -1;
}
</style>

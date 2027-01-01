<script setup lang="ts">
import { computed, ref } from 'vue'
import type { ChannelEvent, DiscordSettings } from '../../shared/messages'
import { call } from '../api'
import { sendTestMessage } from '../messages'
import { showMessage } from '../store'
import FormDialog from './FormDialog.vue'

/** Where the bot posts one kind of news, or that it doesn't. */
const props = defineProps<{ event: ChannelEvent; title: string; settings: DiscordSettings }>()
const emit = defineEmits<{ saved: []; close: [] }>()

const explanation: Record<ChannelEvent, string> = {
  article: 'When an article is published for the first time. Changes to an article are never posted.',
  results: 'When the results of a race go online for the first time. Changes are never posted, and neither are races of more than two weeks ago.',
  report: 'When a steward report is published for the first time. Changes are never posted, and neither are investigations that are still open.',
}

const current = props.settings.channels[props.event]
const channelId = ref(current)
const isKnown = computed(() => props.settings.servers.some((s) => s.channels.some((c) => c.id === current)))
const isBusy = ref(false)
/** In here, as messages elsewhere on the page are behind this window. */
const answer = ref<string>()

async function submit() {
  await call('PUT', `/discord/channels/${props.event}`, { channelId: channelId.value })
  emit('saved')
}

async function test() {
  isBusy.value = true
  answer.value = undefined
  try {
    await sendTestMessage(props.event)
    answer.value = 'Sent, have a look in Discord.'
  } catch (e) {
    answer.value = (e as Error).message
    showMessage(answer.value, true)
  }
  isBusy.value = false
}
</script>

<template>
  <FormDialog :title="title" :submit="submit" :is-disabled="isBusy || channelId === current" @close="emit('close')">
    <p class="muted">{{ explanation[event] }}</p>
    <label class="field">
      <span>Channel</span>
      <select v-model="channelId" class="input">
        <option :value="null">Off, don't post this</option>
        <option v-if="current && !isKnown" :value="current">A channel that the bot can't find</option>
        <optgroup v-for="(server, i) in settings.servers" :key="i" :label="server.name">
          <option v-for="c in server.channels" :key="c.id" :value="c.id">#{{ c.name }}</option>
        </optgroup>
      </select>
    </label>
    <p v-if="answer" role="status">{{ answer }}</p>
    <template #other>
      <button v-if="current" type="button" class="button" :disabled="isBusy || channelId !== current" @click="test">Send a test message</button>
      <span v-else />
    </template>
  </FormDialog>
</template>

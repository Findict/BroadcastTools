<script setup lang="ts">
import { ref, watch } from 'vue'
import { messageKinds, type MessageKind, type Notifications } from '../../shared/messages'
import { call } from '../api'
import { loadMe, showMessage } from '../store'
import DiscordLink from './DiscordLink.vue'

/** What a driver gets private messages about in Discord. Every choice is saved right away. */
const props = defineProps<{ notifications: Notifications }>()

const names: Record<MessageKind, string> = {
  article: 'An article about me is published',
  returned: 'An editor sends my article back to me',
  results: 'The results of a race that I drove are in',
  investigation: 'The stewards start an investigation that involves me',
  report: 'An investigation that involves me is closed',
}

const pick = () => Object.fromEntries(messageKinds.map((kind) => [kind, props.notifications[kind]])) as Record<MessageKind, boolean>
const form = ref(pick())
const isBusy = ref(false)
watch(() => props.notifications, () => (form.value = pick()))

async function run(action: () => Promise<unknown>, message: string) {
  isBusy.value = true
  try {
    await action()
    showMessage(message)
  } catch (error) {
    showMessage((error as Error).message, true)
  }
  // Also tells whether Discord refused a message. And after an error, what is really saved.
  await loadMe()
  form.value = pick()
  isBusy.value = false
}

const submit = () => run(() => call('PUT', '/me/notifications', form.value), 'Saved')
const test = () => run(() => call('POST', '/me/notifications/test'), 'Sent, have a look in Discord')
</script>

<template>
  <section class="panel">
    <h2>Notifications</h2>
    <div class="padded stack">
      <p class="muted">Get a private message in Discord when:</p>
      <div class="choices">
        <label v-for="kind in messageKinds" :key="kind" class="check"><input v-model="form[kind]" type="checkbox" :disabled="isBusy" @change="submit" />{{ names[kind] }}</label>
      </div>
      <div v-if="notifications.isBlocked" class="blocked stack" role="alert">
        <p><strong>Discord did not let us send you a message.</strong> Make sure that you are in our Discord server, and that you allow direct messages from its members: right-click the server, then Privacy Settings. Then send yourself a test message.</p>
        <p><DiscordLink class="button">Join us on Discord</DiscordLink></p>
      </div>
      <p><button type="button" class="button" :disabled="isBusy" @click="test">Send me a test message</button></p>
    </div>
  </section>
</template>

<style scoped>
.choices {
  display: grid;
  justify-items: start;
}

.check {
  padding: 0.3rem 0;
}

.blocked {
  padding: 1rem;
  background: rgb(255 120 100 / 10%);
  border-radius: 0.6rem;
}
</style>

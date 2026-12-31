<script setup lang="ts">
import { ref } from 'vue'
import { showMessage } from '../store'

/** Only on the test site: uses a real bot instead of the fake Discord. See scripts/real-bot.mjs. */
const emit = defineEmits<{ changed: [] }>()

const BOT = 'http://127.0.0.1:8799/bot'

const bot = ref<{ id: string; name: string } | null>(null)
const token = ref('')
const isBusy = ref(false)

async function ask(method: 'GET' | 'PUT' | 'DELETE', body?: object) {
  isBusy.value = true
  try {
    const response = await fetch(BOT, { method, headers: body && { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) })
    const answer = await response.json()
    if (!response.ok) throw new Error(answer.error)
    bot.value = answer.bot
    token.value = ''
    if (method !== 'GET') emit('changed')
  } catch (e) {
    showMessage((e as Error).message, true)
  }
  isBusy.value = false
}
void ask('GET')
</script>

<template>
  <form class="panel padded stack" @submit.prevent="ask('PUT', { token })">
    <h2>Real bot (test site only)</h2>
    <template v-if="bot">
      <p>Connected as <strong>{{ bot.name }}</strong>. Messages now go to the real Discord.</p>
      <div class="row">
        <a class="button" :href="`https://discord.com/oauth2/authorize?client_id=${bot.id}&scope=bot&permissions=19456`" target="_blank" rel="noopener">Add this bot to a server</a>
        <button type="button" class="button" :disabled="isBusy" @click="ask('DELETE')">Disconnect</button>
      </div>
    </template>
    <template v-else>
      <p class="muted">Without a token, messages go to a fake Discord on this computer. The token is forgotten when the test site stops.</p>
      <label class="field"><span>Bot token</span><input v-model.trim="token" class="input" type="password" required autocomplete="off" /></label>
      <p><button class="button primary" :disabled="isBusy || !token">Connect</button></p>
    </template>
  </form>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import type { AppKey } from '../../../shared/league'
import { call } from '../../api'
import { showMessage } from '../../store'

const keys = ref<AppKey[]>()
const error = ref<string>()
const isBusy = ref(false)
/** Only there right after making it, as the server doesn't know it any more either. */
const code = ref<string>()

async function load() {
  try {
    keys.value = await call<AppKey[]>('GET', '/me/keys')
    error.value = undefined
  } catch (e) {
    error.value = (e as Error).message
  }
}
void load()

async function run(action: () => Promise<unknown>) {
  isBusy.value = true
  try {
    await action()
  } catch (e) {
    showMessage((e as Error).message, true)
  }
  await load()
  isBusy.value = false
}

const add = () => run(async () => (code.value = (await call<{ code: string }>('POST', '/me/keys')).code))

const remove = (key: AppKey) =>
  run(async () => {
    await call('DELETE', `/me/keys/${key.id}`)
    code.value = undefined
    showMessage('This code no longer works')
  })

const copy = () =>
  navigator.clipboard.writeText(code.value!).then(
    () => showMessage('Copied'),
    () => showMessage('Copying did not work. Select the code yourself.', true),
  )

const day = (seconds: number) => new Date(seconds * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
</script>

<template>
  <div class="page">
    <div>
      <p class="crumb"><RouterLink to="/manage">Manage</RouterLink></p>
      <h1>Broadcasting app</h1>
      <p class="muted">Send the results from the app straight to this site, instead of entering them twice.</p>
    </div>

    <section class="panel padded stack">
      <h2>Connect the app</h2>
      <ol>
        <li>Make a connection code and copy it.</li>
        <li>In the broadcasting app, open a season or race and choose <strong>Publish to website</strong>.</li>
        <li>Paste the code there. You only do this once on each computer.</li>
      </ol>
      <div v-if="code" class="code">
        <label class="field"><span>Your code. It is only shown now.</span><input :value="code" class="input" readonly @focus="($event.target as HTMLInputElement).select()" /></label>
        <button class="button primary" @click="copy">Copy</button>
      </div>
      <p v-else><button class="button primary" :disabled="isBusy" @click="add">Make a connection code</button></p>
      <p class="muted small">Whoever has this code can change this site in your name, so don't share it. It stops working when you may not post updates any more.</p>
    </section>

    <p v-if="error" class="panel empty">{{ error }}</p>
    <section v-else-if="keys && keys.length > 0" class="panel">
      <h2>Your codes</h2>
      <div v-for="key in keys" :key="key.id" class="key spread">
        <p>
          Made on {{ day(key.createdAt) }}
          <span class="muted small">{{ key.lastUsedAt ? `Last used on ${day(key.lastUsedAt)}` : 'Not used yet' }}</span>
        </p>
        <button class="button danger" :disabled="isBusy" @click="remove(key)">Remove</button>
      </div>
    </section>
  </div>
</template>

<style scoped>
ol {
  margin: 0;
  padding-left: 1.25rem;
  line-height: 1.8;
}

.code {
  display: flex;
  gap: 0.6rem;
  align-items: end;
}

.code > .field {
  flex: 1;
}

.key {
  padding: 0.75rem 1rem;
  border-top: 1px solid var(--line);
}

.key .small {
  display: block;
}
</style>

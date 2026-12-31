<script setup lang="ts">
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { finishLogin, startLogin } from '../api'
import { loadMe } from '../store'

// Discord sends people back to here, by way of the API.
const route = useRoute()
const router = useRouter()

const reasons: Record<string, string> = {
  cancelled: 'You cancelled signing in.',
  expired: 'Signing in took too long. Please try again.',
  discord: 'Discord did not answer as expected. Please try again in a moment.',
}

const result = new URLSearchParams(route.hash.slice(1))
const code = result.get('code')
const error = ref(code ? undefined : (reasons[result.get('error') ?? ''] ?? 'Sign in with your Discord account.'))

if (code) {
  finishLogin(code)
    .then(async (returnTo) => {
      await loadMe()
      await router.replace(returnTo)
    })
    .catch((e: Error) => (error.value = e.message))
}
</script>

<template>
  <div class="page">
    <h1>Sign in</h1>
    <template v-if="error">
      <p>{{ error }}</p>
      <p><button class="button primary" @click="startLogin()">Sign in with Discord</button></p>
    </template>
    <p v-else class="muted" role="status">One moment…</p>
  </div>
</template>

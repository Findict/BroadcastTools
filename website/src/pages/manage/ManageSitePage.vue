<script setup lang="ts">
import { defineAsyncComponent, reactive, ref } from 'vue'
import { call } from '../../api'
import AppIcon from '../../components/AppIcon.vue'
import DiscordChannel from '../../components/DiscordChannel.vue'
import LogoDialog from '../../components/LogoDialog.vue'
import LogoPicker from '../../components/LogoPicker.vue'
import { save, useLeague } from '../../store'

const league = useLeague()
const form = reactive({ ...league.value.data.site })
const isBusy = ref(false)
const isAdding = ref(false)

/** Not in the real site. */
const TestBot = import.meta.env.DEV ? defineAsyncComponent(() => import('../../components/TestBot.vue')) : null
const botVersion = ref(0)

async function submit() {
  isBusy.value = true
  if (await save(() => call('PUT', '/site', form), 'Saved')) Object.assign(form, league.value.data.site)
  isBusy.value = false
}
</script>

<template>
  <div class="page">
    <div>
      <p class="crumb"><RouterLink to="/manage">Manage</RouterLink></p>
      <h1>This site</h1>
    </div>
    <form class="panel padded stack" @submit.prevent="submit">
      <div class="fields">
        <LogoPicker v-model="form.logoId" label="Logo next to the title" background="#0f222a" none-text="Use the original logo">
          <template #none><img src="/logo.png" alt="" width="56" height="56" /></template>
          <button type="button" class="button" @click="isAdding = true"><AppIcon name="plus" />New logo</button>
        </LogoPicker>
        <label class="field wide"><span>Discord invitation</span><input v-model="form.discordUrl" class="input" required maxlength="200" inputmode="url" placeholder="https://discord.gg/abc123" autocomplete="off" /></label>
      </div>
      <p class="muted small">Make sure that the invitation never expires. Every Discord button on this site uses it.</p>
      <p><button class="button primary" :disabled="isBusy">Save</button></p>
    </form>
    <DiscordChannel :key="botVersion" />
    <component :is="TestBot" v-if="TestBot" @changed="botVersion++" />
    <LogoDialog v-if="isAdding" :logo="null" @added="(id) => (form.logoId = id)" @close="isAdding = false" />
  </div>
</template>

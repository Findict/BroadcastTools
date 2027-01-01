<script setup lang="ts">
import { ref } from 'vue'
import { channelEvents, type ChannelEvent, type DiscordSettings } from '../../shared/messages'
import { call } from '../api'
import AppIcon from './AppIcon.vue'
import ChannelDialog from './ChannelDialog.vue'

/** What the bot posts, and in which channels. */
const settings = ref<DiscordSettings>()
const error = ref<string>()
const isBusy = ref(false)
const editing = ref<ChannelEvent>()

const eventName: Record<ChannelEvent, string> = { article: 'New article', results: 'Race results', report: 'Steward report' }

async function load() {
  isBusy.value = true
  try {
    settings.value = await call<DiscordSettings>('GET', '/discord')
    error.value = undefined
  } catch (e) {
    error.value = (e as Error).message
  }
  isBusy.value = false
}
void load()

function channelName(id: string) {
  const channel = settings.value!.servers.flatMap((s) => s.channels).find((c) => c.id === id)
  return channel ? `#${channel.name}` : 'Unknown channel'
}
</script>

<template>
  <section class="panel">
    <h2>Discord bot</h2>
    <p v-if="error" class="text">{{ error }}</p>
    <p v-else-if="!settings" class="text muted" role="status">Loading…</p>
    <p v-else-if="!settings.hasToken" class="text">The bot has no token yet. The README of the website explains how to add it.</p>
    <template v-else>
      <p v-if="settings.error" class="text">{{ settings.error }}</p>
      <p v-else-if="settings.servers.length === 0" class="text">The bot is not in a server yet.</p>
      <ul>
        <li v-for="event in channelEvents" :key="event">
          <span class="event">{{ eventName[event] }}</span>
          <span v-if="settings.channels[event]" class="channel">{{ channelName(settings.channels[event]) }}</span>
          <span v-else class="channel muted">Off</span>
          <button type="button" class="button square" :aria-label="`Edit: ${eventName[event]}`" @click="editing = event"><AppIcon name="edit" /></button>
        </li>
      </ul>
      <div class="row text">
        <a class="button" :href="settings.inviteUrl" target="_blank" rel="noopener">Add the bot to a server</a>
        <button type="button" class="button" :disabled="isBusy" @click="load">Look for channels again</button>
      </div>
      <ChannelDialog v-if="editing" :event="editing" :title="eventName[editing]" :settings="settings" @saved="load" @close="editing = undefined" />
    </template>
  </section>
</template>

<style scoped>
ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

li {
  display: grid;
  grid-template-columns: 7.2rem minmax(0, 1fr) auto;
  gap: 0.75rem;
  align-items: center;
  padding: 0.3rem 1rem;
  border-top: 1px solid var(--line);
}

.event {
  font-weight: 600;
}

.channel {
  overflow-wrap: anywhere;
}

.text {
  padding: 0.6rem 1rem 1rem;
}

ul + .text {
  padding-top: 1rem;
  border-top: 1px solid var(--line);
}
</style>

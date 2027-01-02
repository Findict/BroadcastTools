<script setup lang="ts">
import { ref } from 'vue'
import { channelEvents, type DiscordServer, type DiscordSettings } from '../../shared/messages'
import { call } from '../api'
import { eventNames } from '../messages'
import AppIcon from './AppIcon.vue'
import LeaveServerDialog from './LeaveServerDialog.vue'
import ServerDialog from './ServerDialog.vue'

/** The servers of the bot, and what it posts in each of them. */
const settings = ref<DiscordSettings>()
const error = ref<string>()
const isBusy = ref(false)
const editing = ref<DiscordServer>()
const leaving = ref<DiscordServer>()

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

function channelName(server: DiscordServer, id: string) {
  const channel = server.channels.find((c) => c.id === id)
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
        <li v-for="server in settings.servers" :key="server.id">
          <div class="top">
            <h3>{{ server.name }}</h3>
            <div class="buttons">
              <button v-if="server.isHere" type="button" class="button" :aria-label="`Edit the channels in ${server.name}`" @click="editing = server"><AppIcon name="edit" />Edit</button>
              <button type="button" class="button danger" :aria-label="`${server.isHere ? 'Leave' : 'Remove'} ${server.name}`" @click="leaving = server">{{ server.isHere ? 'Leave' : 'Remove' }}</button>
            </div>
          </div>
          <dl v-if="server.isHere">
            <div v-for="event in channelEvents" :key="event">
              <dt>{{ eventNames[event] }}</dt>
              <dd v-if="server.chosen[event]">{{ channelName(server, server.chosen[event]) }}</dd>
              <dd v-else class="muted">Off</dd>
            </div>
          </dl>
          <p v-else class="muted">The bot is no longer in this server.</p>
        </li>
      </ul>
      <div class="row text">
        <a class="button" :href="settings.inviteUrl" target="_blank" rel="noopener">Add the bot to a server</a>
        <button type="button" class="button" :disabled="isBusy" @click="load">Refresh</button>
      </div>
      <ServerDialog v-if="editing" :server="editing" @saved="load" @close="editing = undefined" />
      <LeaveServerDialog v-if="leaving" :server="leaving" @left="load" @close="leaving = undefined" />
    </template>
  </section>
</template>

<style scoped>
ul,
dl,
dd {
  margin: 0;
  padding: 0;
  list-style: none;
}

li {
  display: grid;
  gap: 0.6rem;
  padding: 0.8rem 1rem 1rem;
  border-top: 1px solid var(--line);
}

.top {
  display: flex;
  gap: 0.75rem;
  align-items: center;
  justify-content: space-between;
}

h3 {
  min-width: 0;
  overflow-wrap: anywhere;
}

.buttons {
  display: flex;
  flex: none;
  gap: 0.5rem;
}

dl {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 11rem), 1fr));
  gap: 0.4rem 1rem;
}

dt {
  color: var(--muted);
  font-size: 0.9rem;
}

/* One line for each on a phone. */
@media (max-width: 40rem) {
  dl > div {
    display: flex;
    gap: 1rem;
    align-items: baseline;
    justify-content: space-between;
  }

  dd {
    text-align: right;
  }
}

dd {
  font-weight: 600;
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

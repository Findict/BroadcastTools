<script setup lang="ts">
import { computed, ref } from 'vue'
import type { DiscordSettings } from '../../shared/league'
import { call } from '../api'
import { articles, loadArticles } from '../articles'
import { savePreview } from '../preview'
import { save } from '../store'

/** Where the bot posts new articles. */
const settings = ref<DiscordSettings>()
const error = ref<string>()
const channelId = ref<string | null>(null)
const isBusy = ref(false)

const isKnown = computed(() => settings.value!.servers.some((s) => s.channels.some((c) => c.id === settings.value!.channelId)))
const isChanged = computed(() => channelId.value !== settings.value!.channelId)

async function load() {
  try {
    settings.value = await call<DiscordSettings>('GET', '/discord')
    channelId.value = settings.value.channelId
    error.value = undefined
  } catch (e) {
    error.value = (e as Error).message
  }
}
void load()

async function submit() {
  isBusy.value = true
  if (await save(() => call('PUT', '/discord/channel', { channelId: channelId.value }), 'Saved')) await load()
  isBusy.value = false
}

async function test() {
  isBusy.value = true
  // An older article has no picture that Discord can get, as only publishing makes one.
  await loadArticles()
  const newest = articles.value?.[0]
  if (newest) await savePreview(`/articles/${newest.id}`, { type: 'article', article: newest })
  await save(() => call('POST', '/discord/test'), 'Sent, have a look in Discord')
  isBusy.value = false
}
</script>

<template>
  <form class="panel padded stack" @submit.prevent="submit">
    <h2>Discord bot</h2>
    <p class="muted">Posts a message when an article is published for the first time. Changes to an article are never posted. A test message shows what it looks like, with the newest article.</p>
    <p v-if="error">{{ error }}</p>
    <p v-else-if="!settings" class="muted" role="status">Loading…</p>
    <p v-else-if="!settings.hasToken">The bot has no token yet. The README of the website explains how to add it.</p>
    <template v-else>
      <p v-if="settings.error">{{ settings.error }}</p>
      <p v-else-if="settings.servers.length === 0">The bot is not in a server yet.</p>
      <label v-if="settings.servers.length > 0 || settings.channelId" class="field">
        <span>Channel for new articles</span>
        <select v-model="channelId" class="input">
          <option :value="null">None, don't post anything</option>
          <option v-if="settings.channelId && !isKnown" :value="settings.channelId">A channel that the bot can't find</option>
          <optgroup v-for="(server, i) in settings.servers" :key="i" :label="server.name">
            <option v-for="c in server.channels" :key="c.id" :value="c.id">#{{ c.name }}</option>
          </optgroup>
        </select>
      </label>
      <div class="row">
        <button class="button primary" :disabled="isBusy || !isChanged">Save</button>
        <button type="button" class="button" :disabled="isBusy || isChanged || !settings.channelId" @click="test">Send a test message</button>
      </div>
      <div class="row">
        <a class="button" :href="settings.inviteUrl" target="_blank" rel="noopener">Add the bot to a server</a>
        <button type="button" class="button" :disabled="isBusy" @click="load">Look for channels again</button>
      </div>
    </template>
  </form>
</template>

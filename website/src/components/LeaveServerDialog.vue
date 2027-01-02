<script setup lang="ts">
import type { DiscordServer } from '../../shared/messages'
import { call } from '../api'
import FormDialog from './FormDialog.vue'

/** Asks whether the bot really has to leave a server, or removes one that it is no longer in. */
const props = defineProps<{ server: DiscordServer }>()
const emit = defineEmits<{ left: []; close: [] }>()

async function submit() {
  await call('DELETE', `/discord/servers/${props.server.id}`)
  emit('left')
}
</script>

<template>
  <FormDialog v-if="server.isHere" :title="`Leave ${server.name}?`" button="Leave this server" is-danger message="The bot left the server" :submit="submit" @close="emit('close')">
    <p>The bot stops posting there, and its channels are forgotten. What it already posted stays.</p>
    <p>Drivers who share no other server with the bot don't get private messages any more.</p>
    <p class="muted">To undo this, someone who manages that server has to add the bot again.</p>
    <template #other><button type="button" class="button" @click="emit('close')">Cancel</button></template>
  </FormDialog>
  <FormDialog v-else :title="`Remove ${server.name}?`" button="Remove" is-danger message="Removed" :submit="submit" @close="emit('close')">
    <p>The bot is no longer in this server. This removes it from the list, together with its channels.</p>
    <template #other><button type="button" class="button" @click="emit('close')">Cancel</button></template>
  </FormDialog>
</template>

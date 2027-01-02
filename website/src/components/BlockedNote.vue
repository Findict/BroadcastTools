<script setup lang="ts">
import DiscordLink from './DiscordLink.vue'
</script>

<template>
  <div class="blocked stack" role="alert">
    <p><strong>Discord did not let us send you a message.</strong> Make sure that you are in our Discord server, and that you allow direct messages from its members: right-click the server, then Privacy Settings. Then send yourself a test message.</p>
    <p><DiscordLink class="button">Join us on Discord</DiscordLink></p>
  </div>
</template>

<style scoped>
.blocked {
  padding: 1rem;
  background: rgb(255 120 100 / 10%);
  border-radius: 0.6rem;
}
</style>

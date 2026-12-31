<script setup lang="ts">
import { ref } from 'vue'
import AppDialog from './AppDialog.vue'
import RaceDriverPicker from './RaceDriverPicker.vue'

/** Adds drivers to something about a race, such as a steward report. */
defineProps<{ raceId: number; exclude: number[] }>()
const emit = defineEmits<{ close: []; add: [ids: number[]] }>()

const chosen = ref<number[]>([])
</script>

<template>
  <AppDialog title="Add drivers" @close="emit('close')">
    <RaceDriverPicker v-model="chosen" :race-id="raceId" :exclude="exclude" />
    <div class="spread">
      <span class="muted" role="status">{{ chosen.length === 0 ? 'Nobody chosen' : `${chosen.length} chosen` }}</span>
      <button type="button" class="button primary" :disabled="chosen.length === 0" @click="emit('add', chosen)">Add</button>
    </div>
  </AppDialog>
</template>

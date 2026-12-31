<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { Race } from '../../shared/league'
import type { OwnStory } from '../../shared/stories'
import { call } from '../api'
import { me, useLeague } from '../store'
import AppIcon from './AppIcon.vue'
import StoryList from './StoryList.vue'

/** What drivers wrote about a race, and for whoever was in it a way to do that too. */
const props = defineProps<{ race: Race }>()

const league = useLeague()
const count = ref(0)
const own = ref<OwnStory>()

const canWrite = computed(() => me.value?.claim?.status === 'confirmed' && league.value.getResults(props.race.id).some((r) => r.driverId === me.value!.claim!.driverId))
watch(
  [canWrite, () => props.race.id],
  async () => {
    own.value = canWrite.value ? (await call<OwnStory[]>('GET', '/me/stories').catch(() => [])).find((s) => s.raceId === props.race.id) : undefined
  },
  { immediate: true },
)
const isButtonShown = computed(() => canWrite.value && (own.value !== undefined || me.value!.posting !== 'blocked'))
</script>

<template>
  <section v-show="count > 0 || isButtonShown" class="stack">
    <div class="spread">
      <h2>Race reports by drivers</h2>
      <RouterLink v-if="isButtonShown" :to="`/races/${race.id}/report`" class="button"><AppIcon :name="own ? 'edit' : 'plus'" />{{ own ? 'Your report' : 'Write your report' }}</RouterLink>
    </div>
    <p v-if="own?.status === 'waiting'" class="muted">Your report is waiting for approval by an admin.</p>
    <p v-else-if="own?.status === 'hidden'" class="muted">Your report was hidden by an admin.</p>
    <StoryList :race-id="race.id" @loaded="(n) => (count = n)" />
    <p v-if="count === 0" class="muted">Nobody has written about this race yet.</p>
  </section>
</template>

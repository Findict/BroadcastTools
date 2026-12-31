<script setup lang="ts">
import { computed, ref } from 'vue'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import { MAX_STORY, type OwnStory } from '../../shared/stories'
import { call } from '../api'
import TextEditor from '../components/TextEditor.vue'
import { seasonName } from '../format'
import { isMeLoaded, me, save, useLeague } from '../store'
import NotFoundPage from './NotFoundPage.vue'

/** Where drivers write their own report of a race. */
const props = defineProps<{ id: number }>()

const league = useLeague()
const router = useRouter()

const race = computed(() => league.value.races.get(props.id))
const wasThere = computed(() => league.value.getResults(props.id).some((r) => r.driverId === me.value?.claim?.driverId))
const own = ref<OwnStory>()
const text = ref('')
const isLoaded = ref(false)
const error = ref<string>()
const isBusy = ref(false)
const isDeleting = ref(false)
const isChanged = computed(() => text.value !== (own.value?.text ?? ''))

call<OwnStory[]>('GET', '/me/stories').then(
  (stories) => {
    own.value = stories.find((s) => s.raceId === props.id)
    text.value = own.value?.text ?? ''
    isLoaded.value = true
  },
  (e: Error) => (error.value = e.message),
)

async function run(action: () => Promise<unknown>, message: string) {
  isBusy.value = true
  if (await save(action, message)) {
    // Nothing left to lose when leaving.
    own.value = { ...own.value!, text: text.value }
    await router.push(`/races/${props.id}`)
  }
  isBusy.value = false
}

const needsApproval = computed(() => me.value?.posting === 'approval')
const submit = () => run(() => call('PUT', `/me/stories/${props.id}`, { text: text.value }), needsApproval.value ? 'Sent! An editor will look at it first.' : 'Your report is saved')
const remove = () => run(() => call('DELETE', `/me/stories/${props.id}`), 'Report deleted')

onBeforeRouteLeave(() => !isChanged.value || confirm('Your changes are not saved. Leave anyway?'))
</script>

<template>
  <NotFoundPage v-if="!race" />
  <p v-else-if="isMeLoaded && !me" class="panel empty">Please <RouterLink to="/me">sign in</RouterLink> first.</p>
  <p v-else-if="error" class="panel empty">{{ error }}</p>
  <p v-else-if="!isLoaded || !isMeLoaded" class="muted" role="status">Loading…</p>
  <div v-else class="page">
    <div>
      <p class="crumb"><RouterLink :to="`/races/${id}`">{{ race.title }}, {{ seasonName(league.getSeason(race.seasonId)!.season) }}</RouterLink></p>
      <h1>Your race report</h1>
      <p class="muted">How did you experience this race?</p>
    </div>
    <p v-if="!own && me!.claim?.status !== 'confirmed'" class="panel empty">You can write reports once an admin has confirmed your driver profile. See <RouterLink to="/me">your profile</RouterLink>.</p>
    <p v-else-if="!own && !wasThere" class="panel empty">You can only write about races that you were in.</p>
    <p v-else-if="!own && me!.posting === 'blocked'" class="panel empty">You are not allowed to post reports.</p>
    <form v-else class="stack" @submit.prevent="submit">
      <p v-if="own?.status === 'hidden'" class="panel padded">This report is not on the site. Only you, the editors and the admins can see it.</p>
      <p v-else-if="own?.status === 'waiting'" class="panel padded">This report is waiting for approval.</p>
      <p v-else-if="needsApproval" class="panel padded">An editor reads your report first. After that, everyone can see it.</p>
      <p v-if="own && me!.posting === 'blocked'" class="panel padded">You are not allowed to post reports, so you can only delete this one.</p>
      <TextEditor v-else v-model="text" label="Your race report" :maxlength="MAX_STORY" />
      <div v-if="isDeleting" class="panel padded stack">
        <p>Delete your report? This can't be undone.</p>
        <div class="row">
          <button type="button" class="button danger" :disabled="isBusy" @click="remove">Yes, delete</button>
          <button type="button" class="button" @click="isDeleting = false">No</button>
        </div>
      </div>
      <div v-else class="spread">
        <button v-if="own" type="button" class="button danger" :disabled="isBusy" @click="isDeleting = true">Delete</button>
        <span v-else />
        <button v-if="me!.posting !== 'blocked'" class="button primary" :disabled="isBusy || !isChanged || !text.trim()">{{ own ? 'Save' : needsApproval ? 'Send' : 'Post' }}</button>
      </div>
    </form>
  </div>
</template>

<style scoped>
form {
  max-width: 50rem;
}
</style>

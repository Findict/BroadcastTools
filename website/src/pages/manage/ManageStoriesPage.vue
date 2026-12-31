<script setup lang="ts">
import { computed, ref } from 'vue'
import { MAX_STORY, type OwnStory, type StoryStatus } from '../../../shared/stories'
import { call } from '../../api'
import { formatMoment } from '../../articles'
import RichText from '../../components/RichText.vue'
import TextEditor from '../../components/TextEditor.vue'
import { seasonName } from '../../format'
import { save, useLeague } from '../../store'

const league = useLeague()
const stories = ref<OwnStory[]>()
const error = ref<string>()
const isBusy = ref(false)
const editing = ref<{ id: number; text: string }>()
const deletingId = ref<number>()

async function load() {
  try {
    stories.value = await call<OwnStory[]>('GET', '/stories')
  } catch (e) {
    error.value = (e as Error).message
  }
}
void load()

const parts = computed(() =>
  [
    { title: 'Waiting for approval', stories: stories.value?.filter((s) => s.status === 'waiting') ?? [], empty: '' },
    { title: 'All reports', stories: stories.value?.filter((s) => s.status !== 'waiting') ?? [], empty: 'There are no reports yet.' },
  ].filter((p) => p.stories.length > 0 || p.empty),
)

function raceName(id: number) {
  const race = league.value.races.get(id)
  return race ? `${race.title}, ${seasonName(league.value.getSeason(race.seasonId)!.season)}` : 'a race that is gone'
}

async function run(action: () => Promise<unknown>, message: string) {
  isBusy.value = true
  const isDone = await save(action, message)
  await load()
  if (isDone) editing.value = deletingId.value = undefined
  isBusy.value = false
}

const change = (story: OwnStory, status: StoryStatus, message: string, text = story.text) => run(() => call('PUT', `/stories/${story.id}`, { text, status, revision: story.revision }), message)
const remove = (story: OwnStory) => run(() => call('DELETE', `/stories/${story.id}`), 'Report deleted')
</script>

<template>
  <div class="page">
    <div>
      <p class="crumb"><RouterLink to="/manage">Manage</RouterLink></p>
      <h1>Race reports by drivers</h1>
      <p class="muted">Under <RouterLink to="/manage/members">Members</RouterLink> you choose who can post right away, who needs approval first, and who can't post.</p>
    </div>
    <p v-if="error" class="panel empty">{{ error }}</p>
    <p v-else-if="!stories" class="muted" role="status">Loading…</p>
    <template v-else>
      <section v-for="part in parts" :key="part.title" class="panel">
        <h2>{{ part.title }}</h2>
        <p v-if="part.stories.length === 0" class="empty">{{ part.empty }}</p>
        <article v-for="story in part.stories" :key="story.id" class="stack">
          <div>
            <p>
              <strong><RouterLink :to="`/drivers/${story.driverId}`">{{ league.drivers.get(story.driverId)?.name }}</RouterLink></strong> about <RouterLink :to="`/races/${story.raceId}`">{{ raceName(story.raceId) }}</RouterLink>
              <span v-if="story.status === 'hidden'" class="badge out">Hidden</span>
            </p>
            <p class="muted small">{{ formatMoment(story.createdAt) }}</p>
          </div>
          <TextEditor v-if="editing?.id === story.id" v-model="editing.text" label="Text" :maxlength="MAX_STORY" />
          <RichText v-else :text="story.text" :level="3" />
          <div v-if="deletingId === story.id" class="row">
            <span>Delete this report? This can't be undone.</span>
            <button class="button danger" :disabled="isBusy" @click="remove(story)">Yes, delete</button>
            <button class="button" @click="deletingId = undefined">No</button>
          </div>
          <div v-else-if="editing?.id === story.id" class="row">
            <button class="button primary" :disabled="isBusy || !editing.text.trim()" @click="change(story, story.status, 'Report saved', editing.text)">Save</button>
            <button class="button" @click="editing = undefined">Cancel</button>
          </div>
          <div v-else class="row">
            <button v-if="story.status === 'waiting'" class="button primary" :disabled="isBusy" @click="change(story, 'visible', 'Everyone can read this report now')">Approve</button>
            <button v-if="story.status === 'hidden'" class="button" :disabled="isBusy" @click="change(story, 'visible', 'Everyone can read this report now')">Show again</button>
            <button v-else class="button" :disabled="isBusy" @click="change(story, 'hidden', 'Only the driver and admins can see it now')">{{ story.status === 'waiting' ? 'Reject' : 'Hide' }}</button>
            <button class="button" @click="editing = { id: story.id, text: story.text }">Edit</button>
            <button class="button danger" @click="deletingId = story.id">Delete</button>
          </div>
        </article>
      </section>
    </template>
  </div>
</template>

<style scoped>
article {
  padding: 1rem;
  border-top: 1px solid var(--line);
}
</style>

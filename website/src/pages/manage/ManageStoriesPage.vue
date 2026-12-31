<script setup lang="ts">
import { computed, ref } from 'vue'
import { MAX_STORY, type ManagedStory, type StoryStatus } from '../../../shared/stories'
import { call } from '../../api'
import { formatMoment } from '../../articles'
import FlagDialog from '../../components/FlagDialog.vue'
import RichText from '../../components/RichText.vue'
import TextEditor from '../../components/TextEditor.vue'
import { seasonName } from '../../format'
import { loadMe, may, me, save, useLeague } from '../../store'

const league = useLeague()
const stories = ref<ManagedStory[]>()
const error = ref<string>()
const isBusy = ref(false)
const editing = ref<{ id: number; text: string }>()
const deletingId = ref<number>()
const flaggingId = ref<number>()

async function load() {
  try {
    stories.value = await call<ManagedStory[]>('GET', '/stories')
  } catch (e) {
    error.value = (e as Error).message
  }
}
void load()

const parts = computed(() =>
  [
    { title: 'Flagged', stories: stories.value?.filter((s) => s.flag) ?? [], empty: '' },
    { title: 'Waiting for approval', stories: stories.value?.filter((s) => s.status === 'waiting' && !s.flag) ?? [], empty: '' },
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
  await Promise.all([load(), loadMe()])
  if (isDone) editing.value = deletingId.value = undefined
  isBusy.value = false
}

/** The same rules as in the API. */
const mayDecide = (story: ManagedStory) => story.status === 'waiting' && (may('admin') || (!story.flag && story.userId !== me.value?.id))
const decide = (story: ManagedStory, isApproved: boolean) =>
  run(() => call('PUT', `/stories/${story.id}/approval`, { isApproved, revision: story.revision }), isApproved ? 'Everyone can read this report now' : 'This report stays off the site')

const change = (story: ManagedStory, status: StoryStatus, message: string, text = story.text) => run(() => call('PUT', `/stories/${story.id}`, { text, status, revision: story.revision }), message)
function closeFlag() {
  flaggingId.value = undefined
  void load()
}

const remove = (story: ManagedStory) => run(() => call('DELETE', `/stories/${story.id}`), 'Report deleted')
</script>

<template>
  <div class="page">
    <div>
      <p class="crumb"><RouterLink to="/manage">Manage</RouterLink></p>
      <h1>Race reports by drivers</h1>
      <p class="muted">Is something wrong with a report? Flag it: it leaves the site until an admin has looked at it, and its driver needs approval from then on.</p>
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
              <span v-if="story.posting && story.posting !== 'free'" class="badge">Driver is {{ story.posting === 'blocked' ? 'banned' : 'restricted' }}</span>
            </p>
            <p class="muted small">{{ formatMoment(story.createdAt) }}</p>
          </div>
          <p v-if="story.flag" class="flag">Flagged{{ story.flag.by ? ` by ${story.flag.by}` : '' }} on {{ formatMoment(story.flag.at) }}{{ story.flag.reason ? `: ${story.flag.reason}` : '.' }}</p>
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
            <template v-if="mayDecide(story)">
              <button class="button primary" :disabled="isBusy" @click="decide(story, true)">{{ story.flag ? 'Back on the site' : 'Approve' }}</button>
              <button class="button" :disabled="isBusy" @click="decide(story, false)">Reject</button>
            </template>
            <p v-else-if="story.status === 'waiting'" class="muted">{{ story.flag ? 'An admin decides about this one.' : 'Someone else has to approve your own report.' }}</p>
            <button v-if="!story.flag && story.status !== 'hidden'" class="button" @click="flaggingId = story.id">Flag</button>
            <template v-if="may('admin')">
              <button v-if="story.status === 'hidden'" class="button" :disabled="isBusy" @click="change(story, 'visible', 'Everyone can read this report now')">Show again</button>
              <button v-if="story.status === 'visible'" class="button" :disabled="isBusy" @click="change(story, 'hidden', 'This report is off the site')">Hide</button>
              <button class="button" @click="editing = { id: story.id, text: story.text }">Edit</button>
              <button class="button danger" @click="deletingId = story.id">Delete</button>
              <RouterLink v-if="story.userId" :to="`/manage/members?member=${story.userId}`" class="button">Restrict or ban</RouterLink>
            </template>
          </div>
        </article>
      </section>
      <FlagDialog v-if="flaggingId !== undefined" :id="flaggingId" @close="closeFlag" />
    </template>
  </div>
</template>

<style scoped>
.flag {
  padding: 0.6rem 0.8rem;
  overflow-wrap: anywhere;
  background: rgb(243 207 107 / 12%);
  border-left: 3px solid var(--gold);
}

article {
  padding: 1rem;
  border-top: 1px solid var(--line);
}
</style>

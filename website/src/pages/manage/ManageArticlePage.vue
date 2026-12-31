<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import { MAX_ARTICLE, MAX_TITLE, type Article } from '../../../shared/articles'
import { call, pictureUrl } from '../../api'
import { loadArticles } from '../../articles'
import TextEditor from '../../components/TextEditor.vue'
import { seasonName } from '../../format'
import { shrinkPicture } from '../../picture'
import { save, showMessage, useLeague } from '../../store'

const props = defineProps<{ id: number }>()

/** Wide enough for a sharp picture above an article. */
const PICTURE_SIZE = 1600

const league = useLeague()
const router = useRouter()

const article = ref<Article>()
const error = ref<string>()
/** "about" is a choice such as "raceId-5", or empty. */
const form = ref({ title: '', text: '', about: '' })
const saved = ref('')
const isBusy = ref(false)
const isDeleting = ref(false)

/** A new picture, or null to remove the one that is there. */
const picture = ref<Blob | null>()
const preview = ref('')
const isChanged = computed(() => article.value !== undefined && (picture.value !== undefined || JSON.stringify(form.value) !== saved.value))
const isPublished = computed(() => article.value !== undefined && article.value.publishedAt !== null)

async function load() {
  try {
    const found = await call<Article>('GET', `/drafts/${props.id}`)
    const about = (['seasonId', 'raceId', 'driverId'] as const).find((k) => found[k] !== null)
    form.value = { title: found.title, text: found.text, about: about ? `${about}-${found[about]}` : '' }
    saved.value = JSON.stringify(form.value)
    preview.value = found.pictureVersion ? pictureUrl(found.pictureVersion) : ''
    article.value = found
  } catch (e) {
    error.value = (e as Error).message
  }
}
void load()

const forget = () => picture.value && URL.revokeObjectURL(preview.value)
onUnmounted(forget)

async function onFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  try {
    const small = await shrinkPicture(file, PICTURE_SIZE, 'image/jpeg')
    forget()
    picture.value = small
    preview.value = URL.createObjectURL(small)
  } catch {
    showMessage('This file is not a picture that your browser can read.', true)
  }
  input.value = ''
}

function removePicture() {
  forget()
  picture.value = article.value!.pictureVersion ? null : undefined
  preview.value = ''
}

async function submit(publish: boolean) {
  isBusy.value = true
  const { title, text, about } = form.value
  const [kind, aboutId] = about.split('-')
  const body = { title, text, [kind || 'seasonId']: aboutId ? Number(aboutId) : null, isPublished: publish, revision: article.value!.revision }
  const message = publish === isPublished.value ? 'Article saved' : publish ? 'Everyone can read this article now' : 'This article is a draft again'
  const isDone = await save(async () => {
    // First, so an article never goes online without its picture.
    if (picture.value) await call('PUT', `/articles/${props.id}/picture`, picture.value)
    else if (picture.value === null) await call('DELETE', `/articles/${props.id}/picture`)
    await call('PUT', `/articles/${props.id}`, body)
  }, message)
  if (isDone) {
    forget()
    picture.value = undefined
    await Promise.all([load(), loadArticles()])
    if (publish) await router.push(`/articles/${props.id}`)
  }
  isBusy.value = false
}

async function remove() {
  isBusy.value = true
  if (await save(() => call('DELETE', `/articles/${props.id}`), 'Article deleted')) {
    picture.value = undefined
    saved.value = JSON.stringify(form.value)
    await loadArticles()
    await router.push('/manage/articles')
  }
  isBusy.value = false
}

onBeforeRouteLeave(() => !isChanged.value || confirm('Your changes are not saved. Leave anyway?'))
</script>

<template>
  <p v-if="error" class="panel empty">{{ error }}</p>
  <p v-else-if="!article" class="muted" role="status">Loading…</p>
  <form v-else class="page" @submit.prevent="submit(isPublished)">
    <div>
      <p class="crumb"><RouterLink to="/manage/articles">Articles</RouterLink></p>
      <h1>{{ isPublished ? 'Edit article' : 'Draft' }}</h1>
      <p class="muted">{{ isPublished ? 'Everyone can read this article.' : 'Only editors can see this until you publish it.' }}</p>
    </div>

    <section class="panel padded stack">
      <label class="field"><span>Title</span><input v-model="form.title" class="input" required :maxlength="MAX_TITLE" autocomplete="off" /></label>
      <TextEditor v-model="form.text" label="Text" :maxlength="MAX_ARTICLE" />
      <label class="field">
        <span>About</span>
        <select v-model="form.about" class="input">
          <option value="">Nothing in particular</option>
          <optgroup label="Seasons">
            <option v-for="{ season } in league.seasons" :key="season.id" :value="`seasonId-${season.id}`">{{ seasonName(season) }}</option>
          </optgroup>
          <optgroup v-for="{ season, races } in league.seasons" :key="season.id" :label="`Races of ${seasonName(season)}`">
            <option v-for="race in races" :key="race.id" :value="`raceId-${race.id}`">{{ race.title }}</option>
          </optgroup>
          <optgroup label="Drivers">
            <option v-for="driver in league.data.drivers" :key="driver.id" :value="`driverId-${driver.id}`">{{ driver.name }}</option>
          </optgroup>
        </select>
        <span class="small">The article is also shown on that page.</span>
      </label>
      <div class="field">
        <span>Picture at the top</span>
        <img v-if="preview" :src="preview" alt="" />
        <div class="row">
          <label class="button">{{ preview ? 'Another picture' : 'Choose a picture' }}<input type="file" accept="image/*" class="hidden" @change="onFile" /></label>
          <button v-if="preview" type="button" class="button" @click="removePicture">Remove</button>
        </div>
      </div>
    </section>

    <div v-if="isDeleting" class="panel padded stack">
      <p>Delete this article? This can't be undone.</p>
      <div class="row">
        <button type="button" class="button danger" :disabled="isBusy" @click="remove">Yes, delete</button>
        <button type="button" class="button" @click="isDeleting = false">No</button>
      </div>
    </div>
    <div v-else class="spread">
      <div class="row">
        <button type="button" class="button danger" :disabled="isBusy" @click="isDeleting = true">Delete</button>
        <button v-if="isPublished" type="button" class="button" :disabled="isBusy" @click="submit(false)">Unpublish</button>
      </div>
      <div class="row">
        <button class="button" :class="{ primary: isPublished }" :disabled="isBusy || !isChanged">{{ isPublished ? 'Save' : 'Save draft' }}</button>
        <button v-if="!isPublished" type="button" class="button primary" :disabled="isBusy || !form.text.trim()" @click="submit(true)">Publish</button>
      </div>
    </div>
  </form>
</template>

<style scoped>
.panel {
  max-width: 50rem;
}

img {
  width: 100%;
  max-width: 24rem;
  border-radius: 0.4rem;
}

label.button:focus-within {
  outline: 2px solid var(--lime);
  outline-offset: 2px;
}
</style>

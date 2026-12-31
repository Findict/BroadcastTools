<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import { MAX_ARTICLE, MAX_TITLE, type Draft, type Subject } from '../../../shared/articles'
import { call, pictureUrl } from '../../api'
import { loadArticles } from '../../articles'
import AppIcon from '../../components/AppIcon.vue'
import SubjectDialog from '../../components/SubjectDialog.vue'
import TextEditor from '../../components/TextEditor.vue'
import { shrinkPicture } from '../../picture'
import { savePreview } from '../../preview'
import { save, showMessage, useLeague } from '../../store'
import { describeSubject } from '../../subjects'

const props = defineProps<{ id: number }>()

/** Wide enough for a sharp picture above an article. */
const PICTURE_SIZE = 1600

const league = useLeague()
const router = useRouter()

const article = ref<Draft>()
const error = ref<string>()
const form = ref({ title: '', text: '', about: [] as Subject[] })
const isChoosing = ref(false)
const about = computed(() => form.value.about.map((s) => describeSubject(league.value, s)).filter((s) => s !== undefined))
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
    const found = await call<Draft>('GET', `/drafts/${props.id}`)
    form.value = { title: found.title, text: found.text, about: found.about }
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
  const isNew = publish && !isPublished.value
  const body = { ...form.value, isPublished: publish, revision: article.value!.revision }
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
    if (publish) {
      // Before the page with its link opens, so the picture is there when someone shares it.
      await savePreview(`/articles/${props.id}`, { type: 'article', article: article.value! })
      if (isNew) await post()
      await router.push(`/articles/${props.id}`)
    }
  }
  isBusy.value = false
}

/** The API only posts it when this is the first time that it is published. */
async function post() {
  try {
    const { isPosted } = await call<{ isPosted: boolean }>('POST', `/articles/${props.id}/post`)
    if (isPosted) showMessage('Posted in Discord')
  } catch (e) {
    showMessage(`The article is online, but not posted in Discord. ${(e as Error).message} To try again, unpublish it and publish it again.`, true)
  }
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
      <p class="muted">{{ isPublished ? 'Everyone can read this article.' : 'Only editors can see this until you publish it.' }}{{ !isPublished && article.willBePosted ? ' Publishing it also posts a message in Discord.' : '' }}</p>
    </div>

    <div class="layout">
      <section class="panel padded stack">
        <label class="field"><span>Title</span><input v-model="form.title" class="input" required :maxlength="MAX_TITLE" autocomplete="off" /></label>
        <TextEditor v-model="form.text" label="Text" :maxlength="MAX_ARTICLE" :rows="20" has-pictures />
      </section>
      <section class="panel padded stack">
        <div class="field">
          <span>Picture at the top</span>
          <img v-if="preview" :src="preview" alt="" />
          <div class="row">
            <label class="button">{{ preview ? 'Another picture' : 'Choose a picture' }}<input type="file" accept="image/*" class="hidden" @change="onFile" /></label>
            <button v-if="preview" type="button" class="button" @click="removePicture">Remove</button>
          </div>
        </div>
        <div class="field">
          <span>About</span>
          <ul v-if="about.length > 0">
            <li v-for="s in about" :key="s.key">
              <span>{{ s.name }}<span class="muted small">{{ s.sub }}</span></span>
              <button type="button" class="button square" :aria-label="`Remove ${s.name}`" @click="form.about = form.about.filter((x) => x.type !== s.type || x.id !== s.id)"><AppIcon name="close" /></button>
            </li>
          </ul>
          <div><button type="button" class="button" @click="isChoosing = true">{{ about.length > 0 ? 'Change' : 'Choose' }}</button></div>
          <span class="small">Races, drivers, seasons and steward reports. The article is also shown on their pages.</span>
        </div>
      </section>
    </div>
    <SubjectDialog v-if="isChoosing" v-model="form.about" @close="isChoosing = false" />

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
.layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1.5rem;
  align-items: start;
}

@media (min-width: 60rem) {
  .layout {
    grid-template-columns: minmax(0, 1fr) 20rem;
  }
}

ul {
  display: grid;
  gap: 0.4rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

li {
  display: flex;
  gap: 0.6rem;
  align-items: center;
  padding: 0.3rem 0.3rem 0.3rem 0.75rem;
  background: #0c1d24;
  border-radius: 0.6rem;
}

li > span {
  display: grid;
  flex: 1;
  min-width: 0;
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

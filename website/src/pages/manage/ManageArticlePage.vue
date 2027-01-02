<script setup lang="ts">
import { computed, ref } from 'vue'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import type { Draft, Subject } from '../../../shared/articles'
import { call } from '../../api'
import { loadArticles } from '../../articles'
import ArticleForm from '../../components/ArticleForm.vue'
import { sendMessages } from '../../messages'
import { savePreview } from '../../preview'
import { save } from '../../store'

const props = defineProps<{ id: number }>()

const router = useRouter()

const article = ref<Draft>()
const error = ref<string>()
const form = ref({ title: '', text: '', about: [] as Subject[] })
const saved = ref('')
const isBusy = ref(false)
const isDeleting = ref(false)

/** A new picture, or null to remove the one that is there. */
const picture = ref<Blob | null>()
const isChanged = computed(() => article.value !== undefined && (picture.value !== undefined || JSON.stringify(form.value) !== saved.value))
const isPublished = computed(() => article.value !== undefined && article.value.publishedAt !== null)

async function load() {
  try {
    const found = await call<Draft>('GET', `/drafts/${props.id}`)
    form.value = { title: found.title, text: found.text, about: found.about }
    saved.value = JSON.stringify(form.value)
    article.value = found
  } catch (e) {
    error.value = (e as Error).message
  }
}
void load()

async function submit(publish: boolean) {
  isBusy.value = true
  const body = { ...form.value, isPublished: publish, revision: article.value!.revision }
  const message = publish === isPublished.value ? 'Article saved' : publish ? 'Everyone can read this article now' : 'This article is a draft again'
  const isDone = await save(async () => {
    // First, so an article never goes online without its picture.
    if (picture.value) await call('PUT', `/articles/${props.id}/picture`, picture.value)
    else if (picture.value === null) await call('DELETE', `/articles/${props.id}/picture`)
    await call('PUT', `/articles/${props.id}`, body)
  }, message)
  if (isDone) {
    picture.value = undefined
    await Promise.all([load(), loadArticles()])
    if (publish) {
      // Before the page with its link opens, so the picture is there when someone shares it.
      await savePreview(`/articles/${props.id}`, { type: 'article', article: article.value! })
      void sendMessages()
      await router.push(`/articles/${props.id}`)
    }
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
      <p class="muted">{{ isPublished ? 'Everyone can read this article.' : 'Only editors can see this until you publish it.' }}{{ !isPublished && article.willBePosted ? ' Publishing it also posts a message in Discord.' : '' }}</p>
    </div>

    <ArticleForm v-model="form" v-model:picture="picture" :picture-version="article.pictureVersion" />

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

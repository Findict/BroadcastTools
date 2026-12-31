<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { MAX_TITLE, type ArticleSummary } from '../../../shared/articles'
import { call } from '../../api'
import { articles, formatMoment } from '../../articles'
import AppIcon from '../../components/AppIcon.vue'
import FormDialog from '../../components/FormDialog.vue'
import RankRow from '../../components/RankRow.vue'

const router = useRouter()
const drafts = ref<ArticleSummary[]>()
const error = ref<string>()
const title = ref<string>()

call<ArticleSummary[]>('GET', '/drafts').then((d) => (drafts.value = d), (e: Error) => (error.value = e.message))

let added = 0
const add = async () => (added = (await call<{ id: number }>('POST', '/articles', { title: title.value })).id)

function onClose() {
  title.value = undefined
  if (added) void router.push(`/manage/articles/${added}`)
}
</script>

<template>
  <div class="page">
    <div class="spread">
      <div>
        <p class="crumb"><RouterLink to="/manage">Manage</RouterLink></p>
        <h1>Articles</h1>
      </div>
      <button class="button" @click="title = ''"><AppIcon name="plus" />New article</button>
    </div>
    <p v-if="error" class="panel empty">{{ error }}</p>
    <div v-else class="columns">
      <section class="panel">
        <h2>Drafts</h2>
        <RankRow v-for="a in drafts" :key="a.id" :name="a.title" :sub="a.intro || 'Nothing written yet'" :to="`/manage/articles/${a.id}`"><AppIcon name="right" /></RankRow>
        <p v-if="drafts?.length === 0" class="empty">There are no drafts.</p>
      </section>
      <section class="panel">
        <h2>Published</h2>
        <RankRow v-for="a in articles" :key="a.id" :name="a.title" :sub="formatMoment(a.publishedAt!)" :to="`/manage/articles/${a.id}`"><AppIcon name="right" /></RankRow>
        <p v-if="articles?.length === 0" class="empty">Nothing yet.</p>
      </section>
    </div>
    <FormDialog v-if="title !== undefined" title="New article" :submit="add" @close="onClose">
      <label class="field"><span>Title</span><input v-model="title" class="input" required :maxlength="MAX_TITLE" autocomplete="off" /></label>
    </FormDialog>
  </div>
</template>

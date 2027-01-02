<script setup lang="ts">
import { ref } from 'vue'
import type { ArticleSummary } from '../../../shared/articles'
import type { ReviewSummary } from '../../../shared/reviews'
import { call } from '../../api'
import { articles, formatMoment } from '../../articles'
import AppIcon from '../../components/AppIcon.vue'
import NewArticleDialog from '../../components/NewArticleDialog.vue'
import RankRow from '../../components/RankRow.vue'
import { describeReview } from '../../reviews'
import { loadMe, me } from '../../store'

const drafts = ref<ArticleSummary[]>()
const error = ref<string>()
const isAdding = ref(false)
const reviews = ref<ReviewSummary[]>()

call<ArticleSummary[]>('GET', '/drafts').then((d) => (drafts.value = d), (e: Error) => (error.value = e.message))
call<ReviewSummary[]>('GET', '/reviews').then((r) => (reviews.value = r), (e: Error) => (error.value = e.message))
void loadMe()

/** First those where an editor has to do something. */
const order = (r: ReviewSummary) => (r.status === 'claimed' && r.editorId === me.value?.id ? 0 : r.status === 'submitted' ? 1 : 2)
</script>

<template>
  <div class="page">
    <div class="spread">
      <div>
        <p class="crumb"><RouterLink to="/manage">Manage</RouterLink></p>
        <h1>Articles</h1>
      </div>
      <button class="button" @click="isAdding = true"><AppIcon name="plus" />New article</button>
    </div>
    <p v-if="error" class="panel empty">{{ error }}</p>
    <template v-else>
      <section class="panel">
        <h2>By drivers</h2>
        <RankRow v-for="r in reviews?.toSorted((a, b) => order(a) - order(b))" :key="r.id" :name="r.title" :sub="`By ${r.author}`" :to="`/manage/reviews/${r.id}`">
          <span class="badge" :class="{ gold: order(r) < 2 }">{{ describeReview(r, me!.id) }}</span>
        </RankRow>
        <p v-if="reviews?.length === 0" class="empty">There are none to review. Drivers can write articles on their profile page.</p>
      </section>
      <div class="columns">
        <section class="panel">
          <h2>Drafts</h2>
          <RankRow v-for="a in drafts" :key="a.id" :name="a.title" :sub="a.intro || 'Nothing written yet'" :to="`/manage/articles/${a.id}`"><AppIcon name="right" /></RankRow>
          <p v-if="drafts?.length === 0" class="empty">There are no drafts.</p>
        </section>
        <section class="panel">
          <h2>Published</h2>
          <RankRow v-for="a in articles" :key="a.id" :name="a.title" :sub="formatMoment(a.publishedAt!)" :to="a.isByDriver ? `/manage/reviews/${a.id}` : `/manage/articles/${a.id}`"><AppIcon name="right" /></RankRow>
          <p v-if="articles?.length === 0" class="empty">Nothing yet.</p>
        </section>
      </div>
    </template>
    <NewArticleDialog v-if="isAdding" is-editor @close="isAdding = false" />
  </div>
</template>

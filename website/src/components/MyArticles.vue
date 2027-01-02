<script setup lang="ts">
import { computed, ref } from 'vue'
import type { ReviewSummary } from '../../shared/reviews'
import { call } from '../api'
import { formatMoment } from '../articles'
import { describeReview } from '../reviews'
import { may, me } from '../store'
import AppIcon from './AppIcon.vue'
import NewArticleDialog from './NewArticleDialog.vue'
import RankRow from './RankRow.vue'

/** The articles that a driver wrote, first those that an editor sent back. */
const articles = ref<ReviewSummary[]>()
call<ReviewSummary[]>('GET', '/me/articles').then((a) => (articles.value = a), () => undefined)

const isAdding = ref(false)
const isEditor = computed(() => may('writing'))
const canWrite = computed(() => isEditor.value || (me.value!.claim?.status === 'confirmed' && me.value!.posting !== 'blocked'))
const waiting = computed(() => articles.value?.filter((a) => a.status === 'returned') ?? [])
const others = computed(() => articles.value?.filter((a) => a.status !== 'returned') ?? [])
</script>

<template>
  <section v-if="articles && (articles.length > 0 || canWrite)" class="panel" :class="{ waiting: waiting.length > 0 }">
    <div class="spread">
      <h2>My articles</h2>
      <button v-if="canWrite" class="button" @click="isAdding = true"><AppIcon name="plus" />Write an article</button>
    </div>
    <RankRow v-for="a in waiting" :key="a.id" :name="a.title" :sub="`${a.editor ?? 'An editor'} sent it back to you`" :to="`/me/articles/${a.id}`"><span class="badge gold">{{ describeReview(a) }}</span></RankRow>
    <RankRow v-for="a in others" :key="a.id" :name="a.title" :sub="formatMoment(a.changedAt)" :to="`${a.needsReview ? '/me' : '/manage'}/articles/${a.id}`"><span class="badge" :class="{ lime: a.status === 'published', out: a.status === 'draft' && a.lastAction === 'rejected' }">{{ describeReview(a) }}</span></RankRow>
    <p v-if="articles.length === 0" class="empty">Something to tell about the league? {{ isEditor ? 'Write an article about it.' : 'Write an article, and an editor will look at it with you.' }}</p>
    <NewArticleDialog v-if="isAdding" :is-editor="isEditor" @close="isAdding = false" />
  </section>
</template>

<style scoped>
.waiting {
  border-color: var(--gold);
}
</style>

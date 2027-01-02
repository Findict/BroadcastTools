<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { Article } from '../../shared/articles'
import { ApiError, call, pictureUrl } from '../api'
import { articles, formatMoment } from '../articles'
import RankRow from '../components/RankRow.vue'
import RichText from '../components/RichText.vue'
import { setTitle } from '../router'
import { may, useLeague } from '../store'
import { describeSubject } from '../subjects'
import NotFoundPage from './NotFoundPage.vue'

const props = defineProps<{ id: number }>()

const league = useLeague()
const article = ref<Article>()
const error = ref<ApiError>()

watch(
  () => props.id,
  async () => {
    article.value = error.value = undefined
    try {
      article.value = await call<Article>('GET', `/articles/${props.id}`)
      setTitle(article.value.title)
    } catch (e) {
      error.value = e as ApiError
    }
  },
  { immediate: true },
)

const author = computed(() => league.value.drivers.get(article.value?.authorDriverId ?? 0))
const editors = computed(() => article.value?.editorDriverIds.map((id) => league.value.drivers.get(id)).filter((d) => d !== undefined) ?? [])
const about = computed(() => article.value!.about.map((s) => describeSubject(league.value, s)).filter((s) => s !== undefined))
const others = computed(() => articles.value?.filter((a) => a.id !== props.id).slice(0, 4) ?? [])
</script>

<template>
  <NotFoundPage v-if="error?.status === 404" />
  <p v-else-if="error" class="panel empty">{{ error.message }}</p>
  <p v-else-if="!article" class="muted" role="status">Loading…</p>
  <div v-else class="page">
    <div class="spread">
      <div class="title">
        <p class="crumb"><RouterLink to="/articles">Articles</RouterLink></p>
        <h1>{{ article.title }}</h1>
        <p class="by">
          {{ formatMoment(article.publishedAt!) }}<template v-if="author"> · by <RouterLink :to="`/drivers/${author.id}`">{{ author.name }}</RouterLink></template>
          <template v-for="(editor, i) in editors" :key="editor.id">{{ i > 0 ? ', ' : ' · edited by ' }}<RouterLink :to="`/drivers/${editor.id}`">{{ editor.name }}</RouterLink></template>
        </p>
      </div>
      <RouterLink v-if="may('writing')" :to="article.isByDriver ? `/manage/reviews/${id}` : `/manage/articles/${id}`" class="button">{{ article.isByDriver ? 'Review' : 'Edit article' }}</RouterLink>
    </div>
    <div class="layout" :class="{ alone: about.length === 0 && others.length === 0 }">
      <article class="panel">
        <div v-if="article.pictureVersion" class="picture" :style="{ '--picture': `url('${pictureUrl(article.pictureVersion)}')` }"><img :src="pictureUrl(article.pictureVersion)" alt="" /></div>
        <RichText class="body" :text="article.text" has-pictures />
      </article>
      <aside v-if="about.length > 0 || others.length > 0">
        <section v-if="about.length > 0" class="panel">
          <h2>About</h2>
          <RankRow v-for="s in about" :key="s.key" :name="s.name" :sub="s.sub" :flag-code="s.flagCode" :to="s.to" />
        </section>
        <section v-if="others.length > 0" class="panel">
          <h2>More articles</h2>
          <RankRow v-for="a in others" :key="a.id" :name="a.title" :sub="formatMoment(a.publishedAt!)" :to="`/articles/${a.id}`" />
          <RouterLink to="/articles" class="text-button all">All articles</RouterLink>
        </section>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.title {
  flex: 1 1 14rem;
}

.by a {
  color: inherit;
}

h1 {
  overflow-wrap: anywhere;
}

.layout,
aside {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1.5rem;
  align-items: start;
}

/* Whatever its shape, all of the picture is visible. The rest of the width has the same picture, blurred. */
.picture {
  position: relative;
  display: grid;
  justify-items: center;
  overflow: hidden;
}

.picture::before {
  position: absolute;
  inset: -2rem;
  content: '';
  background: var(--picture) center / cover;
  filter: blur(1.5rem) brightness(0.7);
}

.picture > img {
  position: relative;
  display: block;
  max-height: min(34rem, 75vh);
}

.body {
  --text-width: 52rem;

  padding: 1.25rem 1rem;
  font-size: 1.0625rem;
  line-height: 1.6;
}

.all {
  padding: 0 1rem;
}

@media (min-width: 48rem) {
  .body {
    padding: 2rem;
    font-size: 1.125rem;
  }
}

@media (min-width: 60rem) {
  .layout:not(.alone) {
    grid-template-columns: minmax(0, 1fr) 18rem;
  }
}
</style>

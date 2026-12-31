<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { Article } from '../../shared/articles'
import { ApiError, call, pictureUrl } from '../api'
import { formatMoment } from '../articles'
import RichText from '../components/RichText.vue'
import { seasonName } from '../format'
import { setTitle } from '../router'
import { may, useLeague } from '../store'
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
/** What it is about, with a link to that page. */
const about = computed(() => {
  const { seasonId, raceId, driverId } = article.value!
  const race = league.value.races.get(raceId ?? 0)
  if (race) return { to: `/races/${race.id}`, text: `${race.title}, ${seasonName(league.value.getSeason(race.seasonId)!.season)}` }
  const season = seasonId === null ? undefined : league.value.getSeason(seasonId)?.season
  if (season) return { to: `/seasons/${season.id}`, text: seasonName(season) }
  const driver = league.value.drivers.get(driverId ?? 0)
  return driver && { to: `/drivers/${driver.id}`, text: driver.name }
})
</script>

<template>
  <NotFoundPage v-if="error?.status === 404" />
  <p v-else-if="error" class="panel empty">{{ error.message }}</p>
  <p v-else-if="!article" class="muted" role="status">Loading…</p>
  <article v-else class="page">
    <div>
      <p class="crumb"><RouterLink to="/articles">Articles</RouterLink></p>
      <h1>{{ article.title }}</h1>
      <p class="by">
        {{ formatMoment(article.publishedAt!) }}<template v-if="author"> · by <RouterLink :to="`/drivers/${author.id}`">{{ author.name }}</RouterLink></template>
        <template v-if="about"> · about <RouterLink :to="about.to">{{ about.text }}</RouterLink></template>
      </p>
    </div>
    <div class="panel">
      <img v-if="article.pictureVersion" :src="pictureUrl(article.pictureVersion)" alt="" />
      <RichText class="body" :text="article.text" />
    </div>
    <p v-if="may('writing')"><RouterLink :to="`/manage/articles/${id}`" class="button">Edit article</RouterLink></p>
  </article>
</template>

<style scoped>
.by > a {
  color: inherit;
}

.panel {
  max-width: 50rem;
}

h1 {
  max-width: 50rem;
  overflow-wrap: anywhere;
}

img {
  display: block;
  width: 100%;
  max-height: 32rem;
  object-fit: contain;
}

.body {
  padding: 1.25rem 1rem;
}

@media (min-width: 48rem) {
  .body {
    margin: 0 auto;
    padding: 2rem 1.5rem;
  }
}
</style>

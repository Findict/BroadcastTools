<script setup lang="ts">
import type { ArticleSummary } from '../../shared/articles'
import { pictureUrl } from '../api'
import { formatMoment } from '../articles'

defineProps<{ articles: ArticleSummary[] }>()
</script>

<template>
  <ul>
    <li v-for="article in articles" :key="article.id" class="panel">
      <img v-if="article.pictureVersion" :src="pictureUrl(article.pictureVersion)" alt="" loading="lazy" />
      <span v-else class="picture" />
      <div>
        <p v-if="article.publishedAt" class="muted small">{{ formatMoment(article.publishedAt) }}</p>
        <h3><RouterLink :to="`/articles/${article.id}`">{{ article.title }}</RouterLink></h3>
        <p class="intro">{{ article.intro }}</p>
      </div>
    </li>
  </ul>
</template>

<style scoped>
ul {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 19rem), 1fr));
  gap: 1rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

li {
  position: relative;
  display: flex;
  flex-direction: column;
}

li:hover {
  border-color: var(--teal);
}

img,
.picture {
  flex: none;
  width: 100%;
  aspect-ratio: 16 / 9;
  object-fit: cover;
}

/* Just one gets all of the width. */
@media (min-width: 48rem) {
  li:only-child {
    flex-direction: row;
  }

  li:only-child > :is(img, .picture) {
    width: 45%;
  }

  li:only-child > div {
    align-content: center;
    padding: 1.5rem;
  }
}

/* Without a picture of its own. */
.picture {
  background: url('../streaks.webp') center / cover;
}

li > div {
  display: grid;
  gap: 0.3rem;
  padding: 0.9rem 1rem 1rem;
}

h3 > a {
  color: var(--text);
  text-decoration: none;
}

/* The whole card is the link. */
h3 > a::after {
  position: absolute;
  inset: 0;
  content: '';
}

.intro {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  color: var(--muted);
  overflow-wrap: anywhere;
}
</style>

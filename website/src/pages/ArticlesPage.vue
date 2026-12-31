<script setup lang="ts">
import { articles } from '../articles'
import ArticleList from '../components/ArticleList.vue'
import { may } from '../store'
</script>

<template>
  <div class="page">
    <div class="spread">
      <h1>Articles</h1>
      <RouterLink v-if="may('writing')" to="/manage/articles" class="button">Manage articles</RouterLink>
    </div>
    <p v-if="!articles" class="muted" role="status">Loading…</p>
    <p v-else-if="articles.length === 0" class="panel empty">There are no articles yet.</p>
    <ArticleList v-else :articles="articles" />
  </div>
</template>

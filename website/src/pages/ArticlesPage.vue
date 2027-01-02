<script setup lang="ts">
import { computed, ref } from 'vue'
import { articles } from '../articles'
import AppIcon from '../components/AppIcon.vue'
import ArticleList from '../components/ArticleList.vue'
import NewArticleDialog from '../components/NewArticleDialog.vue'
import { may, me } from '../store'

const isAdding = ref(false)
const isEditor = computed(() => may('writing'))
const canWrite = computed(() => isEditor.value || (me.value?.claim?.status === 'confirmed' && me.value.posting !== 'blocked'))
</script>

<template>
  <div class="page">
    <div class="spread">
      <h1>Articles</h1>
      <div class="row">
        <button v-if="canWrite" class="button" @click="isAdding = true"><AppIcon name="plus" />Write an article</button>
        <RouterLink v-if="isEditor" to="/manage/articles" class="button">Manage articles</RouterLink>
      </div>
    </div>
    <p v-if="!articles" class="muted" role="status">Loading…</p>
    <p v-else-if="articles.length === 0" class="panel empty">There are no articles yet.</p>
    <ArticleList v-else :articles="articles" />
    <NewArticleDialog v-if="isAdding" :is-editor="isEditor" @close="isAdding = false" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Subject } from '../../shared/articles'
import { articles } from '../articles'
import ArticleList from './ArticleList.vue'

/** The articles about at least one of these things. Shows nothing at all when there are none. */
const props = defineProps<{ about: Subject[] }>()

const related = computed(() => articles.value?.filter((a) => a.about.some((s) => props.about.some((p) => p.type === s.type && p.id === s.id))) ?? [])
</script>

<template>
  <section v-if="related.length > 0" class="stack">
    <h2>{{ related.length === 1 ? 'Article' : 'Articles' }}</h2>
    <ArticleList :articles="related" />
  </section>
</template>

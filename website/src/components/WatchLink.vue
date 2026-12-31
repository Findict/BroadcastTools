<script setup lang="ts">
import { videoUrl } from '../../shared/video'

/** To the video of a race on YouTube. The small one is for in a list. */
defineProps<{ id: string; title: string; isSmall?: boolean }>()
</script>

<template>
  <a :href="videoUrl(id)" target="_blank" rel="noopener" class="button watch" :class="{ small: isSmall }" :aria-label="`Watch the ${title} on YouTube`">
    <svg viewBox="0 0 28 20" aria-hidden="true"><rect width="28" height="20" rx="5.5" fill="#f03" /><path d="M11.2 5.7v8.6l7.4-4.3z" fill="#fff" /></svg>
    <span>{{ isSmall ? 'Watch' : 'Watch on YouTube' }}</span>
  </a>
</template>

<style scoped>
/* The colours of YouTube, so it stands out from the buttons of this site. */
.watch {
  color: #0f0f0f;
  background: #fff;
  border-color: transparent;
}

.watch:hover {
  background: #e3e9ea;
}

svg {
  flex: none;
  width: 1.75rem;
  height: 1.25rem;
}

/* Above the link that covers the whole row. */
.small {
  position: relative;
  z-index: 1;
  min-height: 2.25rem;
  padding: 0.2rem 0.7rem;
  font-size: 0.95rem;
}

.small > svg {
  width: 1.4rem;
  height: 1rem;
}

@media (max-width: 40rem) {
  .small > span {
    display: none;
  }
}
</style>

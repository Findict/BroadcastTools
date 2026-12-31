<script setup lang="ts">
import { ref } from 'vue'
import AppIcon from './AppIcon.vue'

/** Only a picture until someone wants to watch, so the page stays fast and YouTube doesn't follow visitors. */
defineProps<{ id: string; title: string }>()

const isPlaying = ref(false)
</script>

<template>
  <div class="video">
    <iframe
      v-if="isPlaying"
      :src="`https://www.youtube-nocookie.com/embed/${id}?autoplay=1`"
      :title="`Video of the ${title}`"
      allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
      allowfullscreen
      referrerpolicy="strict-origin-when-cross-origin"
    />
    <button v-else :aria-label="`Watch the ${title}`" @click="isPlaying = true">
      <img :src="`https://i.ytimg.com/vi/${id}/hqdefault.jpg`" alt="" referrerpolicy="no-referrer" />
      <span class="play"><AppIcon name="play" /></span>
    </button>
  </div>
</template>

<style scoped>
.video {
  width: 100%;
  max-width: 48rem;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  background: #000;
  border: 1px solid var(--line);
  border-radius: var(--radius);
}

iframe,
button,
img {
  display: block;
  width: 100%;
  height: 100%;
  border: 0;
}

button {
  position: relative;
  padding: 0;
  cursor: pointer;
  background: none;
}

img {
  object-fit: cover;
}

.play {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  width: 4.5rem;
  height: 4.5rem;
  margin: auto;
  padding-left: 0.3rem;
  color: #07211b;
  background: var(--lime);
  border-radius: 50%;
  box-shadow: 0 4px 20px rgb(0 0 0 / 60%);
}

.play > svg {
  width: 2.2rem;
  height: 2.2rem;
  fill: currentcolor;
}

button:hover .play {
  background: #e9fba9;
}
</style>

<script setup lang="ts">
/** The top of the page of a race or a season: a picture, a line above and below the title, and buttons. */
defineProps<{ title: string }>()
</script>

<template>
  <header class="hero">
    <slot name="picture" />
    <div class="what">
      <p class="above"><slot name="above" /></p>
      <h1>{{ title }}</h1>
      <p class="details"><slot name="details" /></p>
    </div>
    <div class="actions"><slot /></div>
  </header>
</template>

<style scoped>
.hero {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 1rem;
  align-items: center;
}

/* Without a picture, the text takes its place. */
.what:first-child {
  grid-column: 1 / -1;
}

.above {
  margin-bottom: 0.2rem;
  color: var(--lime);
  font-weight: 600;
}

.above :deep(a) {
  color: inherit;
}

h1 {
  font-size: clamp(1.9rem, 8vw, 3.2rem);
}

.details {
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem 0.75rem;
  align-items: center;
  margin-top: 0.4rem;
}

.actions {
  display: grid;
  grid-column: 1 / -1;
  gap: 0.6rem;
}

.actions:not(:has(.button)) {
  display: none;
}

@media (min-width: 48rem) {
  .hero {
    grid-template-columns: auto minmax(0, 1fr) auto;
    gap: 1.5rem;
    padding: 1.75rem;
  }

  .what:first-child {
    grid-column: 1 / 3;
  }

  .actions {
    grid-column: auto;
    justify-items: end;
  }
}
</style>

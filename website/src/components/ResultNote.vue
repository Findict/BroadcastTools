<script setup lang="ts">
import { ref } from 'vue'
import { useRoute } from 'vue-router'
import type { ScoredResult } from '../../shared/standings'
import AppDialog from './AppDialog.vue'
import StewardPill from './StewardPill.vue'

/** What the stewards have to say about a result: the penalty, or that they are still looking at it. */
const props = defineProps<{ result: ScoredResult; name: string }>()

const route = useRoute()
const isOpen = ref(false)

/** On the page of the race, its reports are further down. */
const linkTo = (reportId: number) => (route.path === `/races/${props.result.raceId}` ? `#report-${reportId}` : `/reports/${reportId}`)
</script>

<template>
  <span class="note">
    <StewardPill v-if="result.isInvestigated" text="Under investigation" />
    <RouterLink v-if="result.penalties.length === 1" :to="linkTo(result.penalties[0].reportId)" :aria-label="`Penalty: ${result.penalties[0].text}`"><StewardPill :text="result.penalties[0].text" is-penalty /></RouterLink>
    <button v-else-if="result.penalties.length > 1" type="button" @click="isOpen = true"><StewardPill :text="`${result.penalties.length} penalties`" is-penalty /></button>

    <AppDialog v-if="isOpen" :title="`Penalties of ${name}`" @close="isOpen = false">
      <ul>
        <li v-for="penalty in result.penalties" :key="penalty.reportId"><RouterLink :to="linkTo(penalty.reportId)" @click="isOpen = false">{{ penalty.text }}</RouterLink></li>
      </ul>
    </AppDialog>
  </span>
</template>

<style scoped>
.note {
  display: flex;
  flex: 0 1 auto;
  gap: 0.3rem;
  align-items: center;
  min-width: 0;
}

/* Above the link of the row itself. */
.note > :is(a, button) {
  position: relative;
  z-index: 1;
  display: flex;
  min-width: 0;
  padding: 0;
  font: inherit;
  text-decoration: none;
  cursor: pointer;
  background: none;
  border: 0;
  border-radius: 1rem;
}

/* Easier to hit with a thumb, without making the row higher. */
.note > :is(a, button)::after {
  position: absolute;
  inset: -0.6rem -0.2rem;
  content: '';
}

.note > :is(a, button):hover {
  filter: brightness(1.15);
}

/* On a phone there is only room for the icon. */
@container who (max-width: 17rem) {
  .note :deep(.pill) {
    padding-inline: 0.3rem;
  }

  .note :deep(.pill > span) {
    position: absolute;
    width: 1px;
    height: 1px;
    clip-path: inset(50%);
  }
}

ul {
  display: grid;
  gap: 0.25rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

li > a {
  display: block;
  padding: 0.6rem 0;
  font-weight: 600;
}
</style>

<script setup lang="ts">
import { ref } from 'vue'
import { useRoute } from 'vue-router'
import type { ScoredResult } from '../../shared/standings'
import AppDialog from './AppDialog.vue'

/** What the stewards have to say about a result: the penalty, or that they are still looking at it. */
const props = defineProps<{ result: ScoredResult; name: string }>()

const route = useRoute()
const isOpen = ref(false)

/** On the page of the race, its reports are further down. */
const linkTo = (reportId: number) => (route.path === `/races/${props.result.raceId}` ? `#report-${reportId}` : `/reports/${reportId}`)
</script>

<template>
  <span class="note">
    <span v-if="result.isInvestigated" class="badge investigated">Under investigation</span>
    <RouterLink v-if="result.penalties.length === 1" :to="linkTo(result.penalties[0].reportId)">{{ result.penalties[0].text }}</RouterLink>
    <button v-else-if="result.penalties.length > 1" type="button" class="text-button" @click="isOpen = true">{{ result.penalties.length }} penalties</button>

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
  flex-wrap: wrap;
  gap: 0.1rem 0.6rem;
  align-items: center;
  justify-self: start;
  font-size: 0.9rem;
}

/* Above the link of the row itself. */
.note > :is(a, button) {
  position: relative;
  z-index: 1;
  min-height: 0;
  padding: 0.25rem 0;
  color: var(--gold);
  font: inherit;
  font-weight: 600;
  line-height: 1.25;
  text-decoration: underline;
}

.investigated {
  color: #2e2003;
  background: var(--gold);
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

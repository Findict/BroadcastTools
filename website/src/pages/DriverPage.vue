<script setup lang="ts">
import { computed, ref, watchEffect } from 'vue'
import AppIcon from '../components/AppIcon.vue'
import CardDialog from '../components/CardDialog.vue'
import DriverDialog from '../components/DriverDialog.vue'
import DriverHero from '../components/DriverHero.vue'
import RankRow from '../components/RankRow.vue'
import RelatedArticles from '../components/RelatedArticles.vue'
import ResultRow from '../components/ResultRow.vue'
import StoryList from '../components/StoryList.vue'
import { formatPeriod, plural, seasonName } from '../format'
import { setTitle } from '../router'
import { may, me, useLeague } from '../store'
import NotFoundPage from './NotFoundPage.vue'

const props = defineProps<{ id: number }>()

const league = useLeague()
const career = computed(() => league.value.getCareer(props.id))
const isEditing = ref(false)
const isShowingCard = ref(false)
const storyCount = ref(0)

watchEffect(() => setTitle(career.value?.driver.name))
</script>

<template>
  <NotFoundPage v-if="!career" />
  <div v-else class="page">
    <DriverHero :career="career">
      <p v-if="me?.claim?.driverId === id"><span class="badge lime">This is you</span></p>
    </DriverHero>

    <div class="row">
      <button class="button" @click="isShowingCard = true"><AppIcon name="card" />Driver card</button>
      <button v-if="may('results')" class="button" @click="isEditing = true">Edit driver</button>
      <RouterLink v-if="me && !me.claim && !may('results')" :to="`/me?driver=${id}`" class="button">This is me</RouterLink>
    </div>

    <div v-if="career.seasons.length > 0" class="columns">
      <section class="panel">
        <h2>Seasons</h2>
        <RankRow
          v-for="s in career.seasons"
          :key="s.view.season.id"
          :position="s.standing && s.results.length > 0 ? s.standing.position : '–'"
          :team="s.standing?.team ?? null"
          :name="seasonName(s.view.season)"
          :sub="[s.standing?.team?.name ?? 'Reserve driver', formatPeriod(s.view)].join(' · ')"
          :value="s.results.length > 0 ? s.standing?.points : undefined"
          value-label="pts"
          :to="`/seasons/${s.view.season.id}`"
        >
          <span v-if="s.isChampion" class="badge gold">Champion</span>
        </RankRow>
      </section>

      <section class="panel">
        <h2>Results</h2>
        <template v-for="s in career.seasons" :key="s.view.season.id">
          <details v-if="s.results.length > 0" :open="s === career.seasons.find((x) => x.results.length > 0)">
            <summary><strong>{{ seasonName(s.view.season) }}</strong> <span class="muted small">{{ plural(s.results.length, 'race') }}</span></summary>
            <ResultRow v-for="result in [...s.results].reverse()" :key="result.raceId" :result="result" show-race />
          </details>
        </template>
        <p v-if="career.results.length === 0" class="empty">No results yet.</p>
      </section>
    </div>

    <section v-show="storyCount > 0" class="stack">
      <h2>Race reports</h2>
      <StoryList :driver-id="id" @loaded="(n) => (storyCount = n)" />
    </section>

    <RelatedArticles :about="[{ type: 'driver', id }]" />

    <CardDialog v-if="isShowingCard" :career="career" @close="isShowingCard = false" />
    <DriverDialog v-if="isEditing" :driver="career.driver" @close="isEditing = false" />
  </div>
</template>

<style scoped>
summary {
  padding: 0.8rem 1rem;
  cursor: pointer;
  border-top: 1px solid var(--line);
}

summary:hover {
  background: rgb(143 214 193 / 8%);
}
</style>

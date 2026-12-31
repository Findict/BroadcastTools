<script setup lang="ts">
import { computed, ref } from 'vue'
import type { OwnStory, StoryStatus } from '../../shared/stories'
import { call } from '../api'
import { seasonName } from '../format'
import { me, useLeague } from '../store'
import AppIcon from './AppIcon.vue'
import RankRow from './RankRow.vue'

/** Their own race reports, and their latest race to write about. */
const league = useLeague()
const stories = ref<OwnStory[]>()
call<OwnStory[]>('GET', '/me/stories').then((s) => (stories.value = s), () => undefined)

const latest = computed(() => {
  const race = league.value.getCareer(me.value!.claim!.driverId)?.results.at(-1)?.race
  return race && me.value!.posting !== 'blocked' && !stories.value?.some((s) => s.raceId === race.id) ? race : undefined
})
const statusText: Record<StoryStatus, string> = { visible: '', waiting: 'Waiting for approval', hidden: 'Hidden by an admin' }

function raceName(id: number) {
  const race = league.value.races.get(id)!
  return `${race.title}, ${seasonName(league.value.getSeason(race.seasonId)!.season)}`
}
</script>

<template>
  <section v-if="stories && (stories.length > 0 || latest)" class="panel">
    <h2>My race reports</h2>
    <RankRow v-if="latest" :name="`Write about ${raceName(latest.id)}`" sub="Your latest race" :to="`/races/${latest.id}/report`"><AppIcon name="plus" /></RankRow>
    <RankRow v-for="story in stories" :key="story.id" :name="raceName(story.raceId)" :sub="statusText[story.status] || 'Everyone can read it'" :to="`/races/${story.raceId}/report`"><AppIcon name="edit" /></RankRow>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import type { OwnStory } from '../../../shared/stories'
import { call } from '../../api'
import AppIcon from '../../components/AppIcon.vue'
import InvestigationDialog from '../../components/InvestigationDialog.vue'
import RankRow from '../../components/RankRow.vue'
import SeasonDialog from '../../components/SeasonDialog.vue'
import { formatPeriod, seasonName, statusName } from '../../format'
import { may, useLeague } from '../../store'

const league = useLeague()
const router = useRouter()
const isAdding = ref(false)
const isInvestigating = ref(false)

/** The number of race reports that need approval. */
const waiting = ref(0)
if (may('admin')) call<OwnStory[]>('GET', '/stories').then((all) => (waiting.value = all.filter((s) => s.status === 'waiting').length), () => undefined)

function raceName(id: number) {
  const race = league.value.races.get(id)!
  return `${race.title}, ${seasonName(league.value.getSeason(race.seasonId)!.season)}`
}

const investigations = computed(() =>
  league.value.data.reports
    .filter((r) => r.isDraft)
    .map((report) => ({ id: report.id, race: raceName(report.raceId), drivers: report.drivers.map((d) => league.value.drivers.get(d.driverId)?.name).join(', ') })),
)
const ordersToCheck = computed(() => league.value.data.ordersToCheck.map((id) => ({ id, name: raceName(id) })))
</script>

<template>
  <div class="page">
    <h1>Manage</h1>
    <section v-if="may('steward') && league.data.results.length > 0" class="panel">
      <div class="spread">
        <h2>Stewards</h2>
        <button class="button" @click="isInvestigating = true"><AppIcon name="plus" />New investigation</button>
      </div>
      <RankRow v-for="race in ordersToCheck" :key="race.id" :name="race.name" sub="The results changed, so check the final order" :to="`/manage/races/${race.id}/order`"><AppIcon name="right" /></RankRow>
      <RankRow v-for="item in investigations" :key="item.id" :name="item.drivers" :sub="`Under investigation · ${item.race}`" :to="`/manage/reports/${item.id}`"><AppIcon name="right" /></RankRow>
      <p v-if="investigations.length + ordersToCheck.length === 0" class="empty">Nothing to do at the moment.</p>
    </section>

    <div class="columns">
      <section v-if="may('steward')" class="panel">
        <div class="spread">
          <h2>Seasons</h2>
          <button class="button" @click="isAdding = true"><AppIcon name="plus" />New season</button>
        </div>
        <RankRow v-for="view in league.seasons" :key="view.season.id" :name="view.season.title" :sub="`${formatPeriod(view)} · ${statusName[view.status]}`" :to="`/manage/seasons/${view.season.id}`"><AppIcon name="right" /></RankRow>
      </section>

      <section class="panel">
        <h2>Everything else</h2>
        <RankRow v-if="may('admin')" name="Members" sub="Confirm profiles and new names, and decide who can change things" to="/manage/members"><AppIcon name="right" /></RankRow>
        <RankRow v-if="may('editor')" name="Articles" sub="Write news and stories for the home page" to="/manage/articles"><AppIcon name="right" /></RankRow>
        <RankRow v-if="may('admin')" name="Race reports by drivers" :sub="waiting > 0 ? `${waiting} waiting for approval` : 'Approve, change, hide or delete them'" to="/manage/stories"><AppIcon name="right" /></RankRow>
        <RankRow v-if="may('admin')" name="This site" sub="The logo next to the title, and the Discord link" to="/manage/site"><AppIcon name="right" /></RankRow>
        <RankRow v-if="may('steward')" name="Drivers" sub="Open a driver to change their name, nickname or flag" to="/drivers"><AppIcon name="right" /></RankRow>
        <RankRow v-if="may('steward')" name="Scoring tables" sub="How many points each position gives" to="/manage/scoring"><AppIcon name="right" /></RankRow>
        <RankRow v-if="may('publisher')" name="Broadcasting app" sub="Send results from the app straight to this site" to="/manage/app"><AppIcon name="right" /></RankRow>
        <RankRow v-if="may('steward')" name="Logos" sub="The pictures of the teams and seasons" to="/manage/logos"><AppIcon name="right" /></RankRow>
      </section>
    </div>
    <InvestigationDialog v-if="isInvestigating" @close="isInvestigating = false" />
    <SeasonDialog v-if="isAdding" :season="null" @close="isAdding = false" @added="(id) => router.push(`/manage/seasons/${id}`)" />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppIcon from '../../components/AppIcon.vue'
import InvestigationDialog from '../../components/InvestigationDialog.vue'
import RankRow from '../../components/RankRow.vue'
import SeasonDialog from '../../components/SeasonDialog.vue'
import { formatPeriod, plural, seasonName, statusName } from '../../format'
import { loadMe, may, me, todoCount, useLeague } from '../../store'

const league = useLeague()
const router = useRouter()
const isAdding = ref(false)
const isInvestigating = ref(false)

// Others can have added something since this visitor came to the site.
void loadMe()

const todo = computed(() => {
  const { articles, reviews, flagged, stories, claims, names, newDrivers } = me.value!.todo
  return [
    { count: reviews, name: `${plural(reviews, 'article')} that you are reviewing`, sub: 'Publish it, or send it back to the driver', to: '/manage/articles' },
    { count: articles, name: `${plural(articles, 'article')} by drivers to review`, sub: 'Nobody has claimed them yet', to: '/manage/articles' },
    { count: flagged, name: `${plural(flagged, 'race report')} flagged by an editor`, sub: 'Not on the site until you decide', to: '/manage/stories' },
    { count: stories, name: `${plural(stories, 'race report')} waiting for approval`, sub: 'Of drivers who are restricted', to: '/manage/stories' },
    { count: claims, name: `${plural(claims, 'driver profile')} to confirm`, sub: 'Is it really them?', to: '/manage/members' },
    { count: newDrivers, name: `${plural(newDrivers, 'new driver')} to approve`, sub: 'They are not on the site yet', to: '/manage/members' },
    { count: names, name: `${plural(names, 'request')} for other names`, sub: 'Of drivers, for their own profile', to: '/manage/members' },
  ].filter((t) => t.count > 0)
})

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
    <section v-if="me && todoCount > 0" class="panel todo">
      <h2>To do</h2>
      <RankRow v-for="item in todo" :key="item.name" :name="item.name" :sub="item.sub" :to="item.to"><AppIcon name="right" /></RankRow>
    </section>
    <section v-if="may('results') && league.data.results.length > 0" class="panel">
      <div class="spread">
        <h2>Stewards</h2>
        <button class="button" @click="isInvestigating = true"><AppIcon name="plus" />New investigation</button>
      </div>
      <RankRow v-for="race in ordersToCheck" :key="race.id" :name="race.name" sub="The results changed, so check the final order" :to="`/manage/races/${race.id}/order`"><AppIcon name="right" /></RankRow>
      <RankRow v-for="item in investigations" :key="item.id" :name="item.drivers" :sub="`Under investigation · ${item.race}`" :to="`/manage/reports/${item.id}`"><AppIcon name="right" /></RankRow>
      <p v-if="investigations.length + ordersToCheck.length === 0" class="empty">Nothing to do at the moment.</p>
    </section>

    <div class="columns">
      <section v-if="may('results')" class="panel">
        <div class="spread">
          <h2>Seasons</h2>
          <button class="button" @click="isAdding = true"><AppIcon name="plus" />New season</button>
        </div>
        <RankRow v-for="view in league.seasons" :key="view.season.id" :name="view.season.title" :sub="`${formatPeriod(view)} · ${statusName[view.status]}`" :to="`/manage/seasons/${view.season.id}`"><AppIcon name="right" /></RankRow>
      </section>

      <section class="panel">
        <h2>Everything else</h2>
        <RankRow v-if="may('admin')" name="Members" sub="Confirm profiles, new drivers and new names, and decide who has which role" to="/manage/members"><AppIcon name="right" /></RankRow>
        <RankRow v-if="may('writing')" name="Articles" sub="Write news and stories, and review those of drivers" to="/manage/articles"><AppIcon name="right" /></RankRow>
        <RankRow v-if="may('writing')" name="Race reports by drivers" sub="Approve and flag them" to="/manage/stories"><AppIcon name="right" /></RankRow>
        <RankRow v-if="may('admin')" name="This site" sub="The logo next to the title, the Discord link and the bot" to="/manage/site"><AppIcon name="right" /></RankRow>
        <RankRow v-if="may('results')" name="Drivers" sub="Open a driver to change their name, nickname or flag" to="/drivers"><AppIcon name="right" /></RankRow>
        <RankRow v-if="may('results')" name="Scoring tables" sub="How many points each position gives" to="/manage/scoring"><AppIcon name="right" /></RankRow>
        <RankRow v-if="may('submit')" name="Broadcasting app" sub="Send results from the app straight to this site" to="/manage/app"><AppIcon name="right" /></RankRow>
        <RankRow v-if="may('results')" name="Logos" sub="The pictures of the teams and seasons" to="/manage/logos"><AppIcon name="right" /></RankRow>
      </section>
    </div>
    <InvestigationDialog v-if="isInvestigating" @close="isInvestigating = false" />
    <SeasonDialog v-if="isAdding" :season="null" @close="isAdding = false" @added="(id) => router.push(`/manage/seasons/${id}`)" />
  </div>
</template>

<style scoped>
.todo {
  border-color: var(--gold);
}
</style>

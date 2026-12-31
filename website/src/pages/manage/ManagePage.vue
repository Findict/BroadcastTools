<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import AppIcon from '../../components/AppIcon.vue'
import RankRow from '../../components/RankRow.vue'
import SeasonDialog from '../../components/SeasonDialog.vue'
import { formatPeriod, statusName } from '../../format'
import { may, useLeague } from '../../store'

const league = useLeague()
const router = useRouter()
const isAdding = ref(false)
</script>

<template>
  <div class="page">
    <h1>Manage</h1>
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
        <RankRow v-if="may('admin')" name="This site" sub="The logo next to the title, and the Discord link" to="/manage/site"><AppIcon name="right" /></RankRow>
        <RankRow v-if="may('steward')" name="Drivers" sub="Open a driver to change their name, nickname or flag" to="/drivers"><AppIcon name="right" /></RankRow>
        <RankRow v-if="may('steward')" name="Scoring tables" sub="How many points each position gives" to="/manage/scoring"><AppIcon name="right" /></RankRow>
        <RankRow v-if="may('publisher')" name="Broadcasting app" sub="Send results from the app straight to this site" to="/manage/app"><AppIcon name="right" /></RankRow>
        <RankRow v-if="may('steward')" name="Logos" sub="The pictures of the teams and seasons" to="/manage/logos"><AppIcon name="right" /></RankRow>
      </section>
    </div>
    <SeasonDialog v-if="isAdding" :season="null" @close="isAdding = false" @added="(id) => router.push(`/manage/seasons/${id}`)" />
  </div>
</template>

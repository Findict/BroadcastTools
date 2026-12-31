<script setup lang="ts">
import { computed, ref, watch, watchEffect } from 'vue'
import type { Report } from '../../shared/league'
import { call } from '../api'
import AppIcon from '../components/AppIcon.vue'
import FlagIcon from '../components/FlagIcon.vue'
import RelatedArticles from '../components/RelatedArticles.vue'
import StewardReport from '../components/StewardReport.vue'
import { formatDate, seasonName } from '../format'
import { setTitle } from '../router'
import { useLeague } from '../store'
import NotFoundPage from './NotFoundPage.vue'

/** One steward report, for a link to it. All reports of a race are on the page of that race. */
const props = defineProps<{ id: number }>()

const league = useLeague()
const summary = computed(() => league.value.data.reports.find((r) => r.id === props.id && !r.isDraft))
const race = computed(() => summary.value && league.value.races.get(summary.value.raceId))
const season = computed(() => race.value && seasonName(league.value.getSeason(race.value.seasonId)!.season))
const report = ref<Report>()
const error = ref<string>()

// Again when the league is loaded again, as that also happens after every change.
watch(
  summary,
  async (found, old) => {
    if (found?.id !== old?.id) report.value = undefined
    if (!found) return
    try {
      const reports = await call<Report[]>('GET', `/races/${found.raceId}/reports`)
      if (found.id === props.id) report.value = reports.find((r) => r.id === found.id)
      error.value = report.value ? undefined : 'This report is not on the site any more.'
    } catch (e) {
      error.value = (e as Error).message
    }
  },
  { immediate: true },
)

watchEffect(() => setTitle(race.value && `Steward report, ${race.value.title}, ${season.value}`))
</script>

<template>
  <NotFoundPage v-if="!race" />
  <div v-else class="page">
    <div>
      <p class="crumb"><RouterLink :to="`/races/${race.id}`">{{ race.title }}, {{ season }}</RouterLink></p>
      <h1 class="row"><FlagIcon :code="race.flagCode" />Steward report</h1>
      <p v-if="race.startTime" class="muted">{{ formatDate(race.startTime) }}</p>
    </div>
    <p v-if="error" class="panel empty">{{ error }}</p>
    <p v-else-if="!report" class="muted" role="status">Loading…</p>
    <StewardReport v-else :report="report" />
    <RelatedArticles :about="[{ type: 'report', id }]" />
    <p><RouterLink :to="`/races/${race.id}`" class="text-button">Results of this race<AppIcon name="right" /></RouterLink></p>
  </div>
</template>

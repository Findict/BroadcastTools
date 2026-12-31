<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import type { Race, Report } from '../../shared/league'
import { call } from '../api'
import { plural } from '../format'
import { may, useLeague } from '../store'
import AppIcon from './AppIcon.vue'
import InvestigationDialog from './InvestigationDialog.vue'
import RaceVideo from './RaceVideo.vue'

/** What the stewards decided about a race. Stewards also see what is still a draft. */
const props = defineProps<{ race: Race }>()

const league = useLeague()
const route = useRoute()

const all = computed(() => league.value.getReports(props.race.id))
const drafts = computed(() => (may('results') ? all.value.filter((r) => r.isDraft) : []))
const hasPublished = computed(() => all.value.some((r) => !r.isDraft))
const reports = ref<Report[]>([])
const error = ref<string>()
const isAdding = ref(false)
const names = (drivers: { driverId: number }[]) => drivers.map((d) => league.value.drivers.get(d.driverId)?.name).join(', ')

/** A penalty in the results links to its report, which can only be scrolled to once it is there. */
async function show() {
  await nextTick()
  const target = /^#report-\d+$/.test(route.hash) ? document.querySelector(route.hash) : null
  target?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

// Again when the league is loaded again, as that also happens after every change.
watch(
  [all, () => props.race.id],
  async () => {
    if (!hasPublished.value) return void (reports.value = [])
    const isFirst = reports.value.length === 0
    try {
      reports.value = await call<Report[]>('GET', `/races/${props.race.id}/reports`)
      error.value = undefined
      if (isFirst) await show()
    } catch (e) {
      error.value = (e as Error).message
    }
  },
  { immediate: true },
)
watch(() => route.hash, show)
</script>

<template>
  <section v-if="hasPublished || may('results')" class="stack">
    <div class="spread">
      <h2>Steward reports</h2>
      <button v-if="may('results')" class="button" @click="isAdding = true"><AppIcon name="plus" />New investigation</button>
    </div>

    <div v-if="drafts.length > 0" class="panel">
      <h3>Not published yet</h3>
      <div v-for="draft in drafts" :key="draft.id" class="draft spread">
        <span>{{ names(draft.drivers) }}</span>
        <RouterLink :to="`/manage/reports/${draft.id}`" class="button">Open draft</RouterLink>
      </div>
    </div>

    <p v-if="error" class="panel empty">{{ error }}</p>
    <article v-for="report in reports" :id="`report-${report.id}`" :key="report.id" class="panel padded stack" :class="{ target: route.hash === `#report-${report.id}` }">
      <div class="spread">
        <h3>{{ names(report.drivers) }}</h3>
        <RouterLink v-if="may('results')" :to="`/manage/reports/${report.id}`" class="button">Edit report</RouterLink>
      </div>
      <RaceVideo v-if="report.videoId" :id="report.videoId" title="incident" />
      <div>
        <p class="label">What happened</p>
        <p class="text">{{ report.description }}</p>
      </div>
      <div>
        <p class="label">Verdict</p>
        <p class="text">{{ report.verdict }}</p>
      </div>
      <ul v-if="report.drivers.some((d) => d.penalty || d.dropped > 0)">
        <li v-for="d in report.drivers" :key="d.driverId">
          <strong>{{ league.drivers.get(d.driverId)?.name }}</strong>: {{ d.penalty ?? 'no penalty' }}<span v-if="d.dropped > 0" class="muted"> · dropped {{ plural(d.dropped, 'position') }}</span>
        </li>
      </ul>
    </article>
    <p v-if="!hasPublished && drafts.length === 0" class="muted">There are no reports of this race.</p>

    <InvestigationDialog v-if="isAdding" :race-id="race.id" @close="isAdding = false" />
  </section>
</template>

<style scoped>
.panel > h3 {
  padding: 0.9rem 1rem 0.6rem;
}

.draft {
  padding: 0.6rem 1rem;
  border-top: 1px solid var(--line);
}

article {
  scroll-margin-top: 1rem;
}

article > .spread:first-child {
  padding: 0;
}

.target {
  border-color: var(--lime);
}

.text {
  max-width: 45rem;
  white-space: pre-line;
}

ul {
  margin: 0;
  padding-left: 1.2rem;
}
</style>

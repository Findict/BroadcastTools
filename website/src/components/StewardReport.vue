<script setup lang="ts">
import type { Report } from '../../shared/league'
import { plural } from '../format'
import { router } from '../router'
import { may, showMessage, useLeague } from '../store'
import AppIcon from './AppIcon.vue'
import RaceVideo from './RaceVideo.vue'
import StewardPill from './StewardPill.vue'

/** One published report, on its own page or on that of the race. */
const props = defineProps<{ report: Report }>()

const league = useLeague()

/** To the page of its own: Discord has a picture for that, but doesn't get to see a place on another page. */
function copyLink() {
  void navigator.clipboard.writeText(new URL(router.resolve(`/reports/${props.report.id}`).href, location.href).href).then(
    () => showMessage('Link copied'),
    () => showMessage('Copying did not work.', true),
  )
}
</script>

<template>
  <article class="panel padded stack">
    <div class="spread">
      <h2>{{ report.drivers.map((d) => league.drivers.get(d.driverId)?.name).join(', ') }}</h2>
      <div class="row">
        <button type="button" class="button" @click="copyLink"><AppIcon name="share" />Copy link</button>
        <RouterLink v-if="may('results')" :to="`/manage/reports/${report.id}`" class="button">Edit report</RouterLink>
      </div>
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
        <strong>{{ league.drivers.get(d.driverId)?.name }}</strong><StewardPill v-if="d.penalty" :text="d.penalty" is-penalty /><span v-else class="muted">No penalty</span><span v-if="d.dropped > 0" class="muted">Dropped {{ plural(d.dropped, 'position') }}</span>
      </li>
    </ul>
  </article>
</template>

<style scoped>
article > .spread:first-child {
  flex-wrap: wrap;
  padding: 0;
}

/* Below each other when there is little room, instead of a very narrow name. */
article > .spread:first-child > h2 {
  flex: 1 1 14rem;
  padding: 0;
  font-size: 1.4rem;
}

.text {
  max-width: 45rem;
  white-space: pre-line;
}

ul {
  display: grid;
  gap: 0.4rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

li {
  display: flex;
  flex-wrap: wrap;
  gap: 0.2rem 0.5rem;
  align-items: center;
}
</style>

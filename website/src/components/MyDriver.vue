<script setup lang="ts">
import { computed, ref } from 'vue'
import { ordinal, seasonName } from '../format'
import { me, useLeague } from '../store'
import AppIcon from './AppIcon.vue'
import CardDialog from './CardDialog.vue'
import DriverHero from './DriverHero.vue'
import ResultRow from './ResultRow.vue'

/** The home screen of someone who is signed in. */
const league = useLeague()
const claim = computed(() => me.value!.claim)
const career = computed(() => (claim.value ? league.value.getCareer(claim.value.driverId) : undefined))
const isShowingCard = ref(false)
const recent = computed(() => career.value?.results.slice(-5).reverse() ?? [])
const current = computed(() => career.value?.seasons.find((s) => s.standing !== null && ['running', 'incomplete'].includes(s.view.status)))
</script>

<template>
  <template v-if="career">
    <DriverHero :career="career" is-link>
      <p v-if="claim!.status === 'provisional'" class="small muted"><span class="badge">Waiting for confirmation</span> An admin still has to confirm that this is you.</p>
      <p v-if="current && current.standing!.results.length > 0" class="season">
        <strong>{{ ordinal(current.standing!.position) }}</strong> in {{ seasonName(current.view.season) }} with <strong>{{ current.standing!.points }}</strong> points
      </p>
      <p><button class="button" @click="isShowingCard = true"><AppIcon name="card" />My driver card</button></p>
    </DriverHero>
    <CardDialog v-if="isShowingCard" :career="career" @close="isShowingCard = false" />
    <section v-if="recent.length > 0" class="panel">
      <div class="spread">
        <h2>Your latest results</h2>
        <RouterLink :to="`/drivers/${career.driver.id}`" class="text-button">All results</RouterLink>
      </div>
      <ResultRow v-for="result in recent" :key="result.raceId" :result="result" show-race show-season />
    </section>
  </template>
  <section v-else class="panel padded spread">
    <div>
      <h2>Welcome, {{ me!.name }}</h2>
      <p v-if="me!.driverRequest" class="muted">An admin still has to approve your new driver profile, {{ me!.driverRequest.name }}.</p>
      <p v-else class="muted">Do you race with us, or do you want to? Claim your driver profile or ask for a new one, and see your own results here.</p>
    </div>
    <RouterLink to="/me" class="button" :class="{ primary: !me!.driverRequest }">{{ me!.driverRequest ? 'My request' : 'My driver profile' }}</RouterLink>
  </section>
</template>

<style scoped>
.season {
  font-size: 1.1rem;
}

.season > strong {
  color: var(--lime);
}
</style>

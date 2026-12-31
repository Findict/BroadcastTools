<script setup lang="ts">
import { computed, ref } from 'vue'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import type { Place } from '../../../shared/finalOrder'
import { call } from '../../api'
import OrderEditor from '../../components/OrderEditor.vue'
import { seasonName } from '../../format'
import { loadLeague, save, useLeague } from '../../store'
import NotFoundPage from '../NotFoundPage.vue'

/** The final order of a race, for when it has to change without a report, or be checked after a correction. */
const props = defineProps<{ id: number }>()

const league = useLeague()
const router = useRouter()

const race = computed(() => league.value.races.get(props.id))
const mustCheck = computed(() => league.value.data.ordersToCheck.includes(props.id))
const getOrder = (): Place[] => league.value.getResults(props.id).map(({ driverId, isDisqualified }) => ({ driverId, isDisqualified }))

/** What it was when this page opened. The API refuses to save when someone else changed it since then. */
const seen = ref(getOrder())
const order = ref([...seen.value])
const isChanged = computed(() => JSON.stringify(order.value) !== JSON.stringify(seen.value))
const isBusy = ref(false)

async function submit() {
  isBusy.value = true
  const isDone = await save(() => call('PUT', `/races/${props.id}/order`, { order: order.value, seen: seen.value }), 'Order saved')
  if (isDone) {
    seen.value = order.value
    await router.push(`/races/${props.id}`)
  } else {
    await loadLeague()
    seen.value = getOrder()
    order.value = [...seen.value]
  }
  isBusy.value = false
}

onBeforeRouteLeave(() => !isChanged.value || confirm('Your changes are not saved. Leave anyway?'))
</script>

<template>
  <NotFoundPage v-if="!race || seen.length === 0" />
  <div v-else class="page">
    <div>
      <p class="crumb"><RouterLink :to="`/races/${id}`">{{ race.title }}, {{ seasonName(league.getSeason(race.seasonId)!.season) }}</RouterLink></p>
      <h1>Final order</h1>
      <p class="muted">The points and all standings use this order. The result on track is kept too.</p>
    </div>
    <p v-if="mustCheck" class="panel padded">The results on track changed after the stewards made this order. Check whether it is still right, and then save it.</p>
    <OrderEditor v-model="order" :race-id="id" />
    <div class="spread">
      <span />
      <button class="button primary" :disabled="isBusy || (!isChanged && !mustCheck)" @click="submit">Save this order</button>
    </div>
  </div>
</template>

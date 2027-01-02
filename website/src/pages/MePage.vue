<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { call, startLogin } from '../api'
import DriverPicker from '../components/DriverPicker.vue'
import NationalityForm from '../components/NationalityForm.vue'
import MyArticles from '../components/MyArticles.vue'
import MyStories from '../components/MyStories.vue'
import NameRequestForm from '../components/NameRequestForm.vue'
import NewDriverForm from '../components/NewDriverForm.vue'
import NotificationSettings from '../components/NotificationSettings.vue'
import RankRow from '../components/RankRow.vue'
import ReminderSettings from '../components/ReminderSettings.vue'
import { plural, roleName } from '../format'
import { isMeLoaded, loadMe, logout, me, showMessage, useLeague } from '../store'

const league = useLeague()
const route = useRoute()

const isBusy = ref(false)
const isAsking = ref(false)
const isNew = ref(false)
const taken = ref<number[]>([])
/** The driver they are about to claim. */
const chosenId = ref(Number(route.query.driver) || null)

const chosen = computed(() => (chosenId.value ? league.value.getCareer(chosenId.value) : undefined))
const mine = computed(() => (me.value?.claim ? league.value.getCareer(me.value.claim.driverId) : undefined))

const loadTaken = async () => (taken.value = me.value ? await call<number[]>('GET', '/claims').catch(() => []) : [])
void loadTaken()

async function change(action: () => Promise<unknown>, message: string) {
  isBusy.value = true
  try {
    await action()
    showMessage(message)
  } catch (error) {
    showMessage((error as Error).message, true)
  }
  await Promise.all([loadMe(), loadTaken()])
  chosenId.value = null
  isNew.value = false
  isAsking.value = false
  isBusy.value = false
}

const claim = (driverId: number) => change(() => call('POST', '/me/claim', { driverId }), 'Claimed! An admin will confirm it.')
const release = () => change(() => call('DELETE', '/me/claim'), 'You let go of this profile')
</script>

<template>
  <p v-if="!isMeLoaded" class="muted" role="status">Loading…</p>
  <div v-else-if="!me" class="page">
    <h1>Sign in</h1>
    <div class="panel padded stack">
      <p>Everything on this site is open to everyone. If you race with us, sign in to claim your driver profile and see your own results on the home page.</p>
      <p><button class="button primary" @click="startLogin(route.fullPath)">Sign in with Discord</button></p>
      <p class="small muted">We only get your Discord name and picture. Not your messages, servers or email address.</p>
    </div>
  </div>
  <div v-else class="page">
    <div class="row">
      <img v-if="me.avatarUrl" :src="me.avatarUrl" alt="" class="avatar" />
      <h1>{{ me.name }}</h1>
      <span v-for="role in me.roles" :key="role" class="badge lime">{{ roleName[role] }}</span>
      <span v-if="me.claim?.status === 'confirmed'" class="badge lime">Driver</span>
    </div>

    <!-- First what waits for them. -->
    <MyArticles v-if="me.returnedArticles > 0" />
    <section class="panel">
      <h2>My driver profile</h2>
      <template v-if="mine">
        <RankRow :name="mine.driver.name" :flag-code="mine.driver.flagCode" :sub="plural(mine.results.length, 'race')" :to="`/drivers/${mine.driver.id}`">
          <span class="badge" :class="{ lime: me.claim!.status === 'confirmed' }">{{ me.claim!.status === 'confirmed' ? 'Confirmed' : 'Waiting for confirmation' }}</span>
        </RankRow>
        <div class="padded stack">
          <p v-if="me.claim!.status === 'provisional'" class="muted">An admin still has to confirm that this is you. You can already see your results on the home page.</p>
          <template v-else>
            <NameRequestForm :driver="mine.driver" :request="me.nameRequest" />
            <NationalityForm :driver="mine.driver" />
          </template>
          <div v-if="isAsking" class="row">
            <span>Let go of this profile? Someone else can claim it then.</span>
            <button class="button danger" :disabled="isBusy" @click="release">Yes, let go</button>
            <button class="button" @click="isAsking = false">No</button>
          </div>
          <p v-else><button class="button" @click="isAsking = true">This isn't me</button></p>
        </div>
      </template>
      <div v-else-if="chosen" class="padded stack">
        <p>Are you <strong>{{ chosen.driver.name }}</strong>, with {{ plural(chosen.results.length, 'race') }}?</p>
        <div class="row">
          <button class="button primary" :disabled="isBusy" @click="claim(chosen.driver.id)">Yes, that's me</button>
          <button class="button" @click="chosenId = null">No</button>
        </div>
      </div>
      <div v-else-if="me.driverRequest || isNew" class="padded">
        <NewDriverForm :key="String(me.driverRequest === null)" :request="me.driverRequest" @cancel="isNew = false" @pick="(d) => (chosenId = d.id)" />
      </div>
      <div v-else class="padded stack">
        <DriverPicker label="Which driver are you?" button="That's me" :exclude="taken" :is-busy="isBusy" @pick="(d) => (chosenId = d.id)" />
        <p class="row"><span class="muted">Never raced with us before?</span><button class="button" @click="isNew = true">I'm new here</button></p>
      </div>
    </section>

    <NotificationSettings v-if="me.notifications" :notifications="me.notifications" />
    <ReminderSettings v-if="me.reminder" :reminder="me.reminder" />

    <MyArticles v-if="me.returnedArticles === 0" />
    <MyStories v-if="me.claim?.status === 'confirmed'" />

    <p><button class="button" @click="logout">Sign out</button></p>
  </div>
</template>

<style scoped>
.avatar {
  width: 3.5rem;
  height: 3.5rem;
  border-radius: 50%;
}
</style>

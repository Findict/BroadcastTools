<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Member, Role } from '../../../shared/league'
import { call } from '../../api'
import DriverPicker from '../../components/DriverPicker.vue'
import { loadMe, me, showMessage, useLeague } from '../../store'

const league = useLeague()
const members = ref<Member[]>()
const error = ref<string>()
const isBusy = ref(false)
/** The member that is being linked with a driver. */
const linkingId = ref<number>()

async function load() {
  try {
    members.value = await call<Member[]>('GET', '/members')
    error.value = undefined
  } catch (e) {
    error.value = (e as Error).message
  }
}
void load()

const waiting = computed(() => members.value?.filter((m) => m.claim?.status === 'provisional') ?? [])
const taken = computed(() => members.value?.flatMap((m) => m.claim?.driverId ?? []) ?? [])
const driverName = (id: number) => league.value.drivers.get(id)?.name ?? 'Unknown driver'
const since = (seconds: number) => new Date(seconds * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

async function change(member: Member, path: 'role' | 'driver', body: unknown, message: string) {
  isBusy.value = true
  try {
    await call('PUT', `/members/${member.id}/${path}`, body)
    showMessage(message)
    linkingId.value = undefined
  } catch (e) {
    showMessage((e as Error).message, true)
  }
  await Promise.all([load(), member.id === me.value?.id ? loadMe() : undefined])
  isBusy.value = false
}

const link = (member: Member, driverId: number) => change(member, 'driver', { driverId }, `${member.name} is now ${driverName(driverId)}`)
const unlink = (member: Member) => change(member, 'driver', { driverId: null }, `${member.name} has no driver profile any more`)
const setRole = (member: Member, role: Role) => change(member, 'role', { role }, 'Saved')
</script>

<template>
  <div class="page">
    <div>
      <p class="crumb"><RouterLink to="/manage">Manage</RouterLink></p>
      <h1>Members</h1>
      <p class="muted">Everyone who signed in with Discord at least once.</p>
    </div>

    <p v-if="error" class="panel empty">{{ error }}</p>
    <p v-else-if="!members" class="muted" role="status">Loading…</p>
    <template v-else>
      <section v-if="waiting.length > 0" class="panel waiting">
        <h2>Waiting for confirmation</h2>
        <div v-for="member in waiting" :key="member.id" class="member">
          <p><strong>{{ member.name }}</strong> <span class="muted">({{ member.username }})</span> says to be <RouterLink :to="`/drivers/${member.claim!.driverId}`">{{ driverName(member.claim!.driverId) }}</RouterLink></p>
          <div class="row">
            <button class="button primary" :disabled="isBusy" @click="link(member, member.claim!.driverId)">Confirm</button>
            <button class="button danger" :disabled="isBusy" @click="unlink(member)">Reject</button>
          </div>
        </div>
      </section>

      <section class="panel">
        <h2>All members</h2>
        <div v-for="member in members" :key="member.id" class="member">
          <div class="who">
            <img v-if="member.avatarUrl" :src="member.avatarUrl" alt="" loading="lazy" />
            <p>
              <strong>{{ member.name }}</strong> <span v-if="member.id === me?.id" class="badge lime">You</span>
              <span class="muted small">{{ member.username }} · last here on {{ since(member.lastLoginAt) }}</span>
            </p>
          </div>
          <div class="controls">
            <label class="field">
              <span>Permissions</span>
              <select v-if="!member.isOwner" :value="member.role" class="input" :disabled="isBusy" @change="setRole(member, ($event.target as HTMLSelectElement).value as Role)">
                <option value="user">Visitor</option>
                <option value="editor">Editor, can change the data</option>
                <option value="admin">Admin, can do everything</option>
              </select>
              <input v-else class="input" value="Owner, always admin" disabled />
            </label>
            <div class="field">
              <span>Driver profile</span>
              <div class="row">
                <template v-if="member.claim">
                  <RouterLink :to="`/drivers/${member.claim.driverId}`">{{ driverName(member.claim.driverId) }}</RouterLink>
                  <span v-if="member.claim.status === 'provisional'" class="badge">Not confirmed</span>
                </template>
                <button class="button" @click="linkingId = linkingId === member.id ? undefined : member.id">{{ linkingId === member.id ? 'Cancel' : member.claim ? 'Change' : 'Link a driver' }}</button>
                <button v-if="member.claim && linkingId === member.id" class="button danger" :disabled="isBusy" @click="unlink(member)">Remove link</button>
              </div>
            </div>
          </div>
          <DriverPicker v-if="linkingId === member.id" :label="`Which driver is ${member.name}?`" button="Link" :exclude="taken" :is-busy="isBusy" @pick="(d) => link(member, d.id)" />
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped>
.member {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.75rem;
  padding: 1rem;
  border-top: 1px solid var(--line);
}

.waiting {
  border-color: var(--lime);
}

.who {
  display: flex;
  gap: 0.75rem;
  align-items: center;
}

.who > img {
  width: 2.5rem;
  height: 2.5rem;
  border-radius: 50%;
}

.who .small {
  display: block;
}

.controls {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(16rem, 100%), 1fr));
  gap: 0.75rem 1.5rem;
}
</style>

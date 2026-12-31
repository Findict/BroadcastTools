<script setup lang="ts">
import { computed, ref } from 'vue'
import { isAllowed, permissions, type Member, type Permission } from '../../../shared/league'
import { postings, type Posting } from '../../../shared/stories'
import { call } from '../../api'
import DriverPicker from '../../components/DriverPicker.vue'
import { permissionName } from '../../format'
import { loadLeague, loadMe, me, showMessage, useLeague } from '../../store'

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
const renaming = computed(() => members.value?.filter((m) => m.claim && m.nameRequest) ?? [])
const taken = computed(() => members.value?.flatMap((m) => m.claim?.driverId ?? []) ?? [])
const driverName = (id: number) => league.value.drivers.get(id)?.name ?? 'Unknown driver'
const since = (seconds: number) => new Date(seconds * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

async function change(member: Member, path: 'permissions' | 'driver' | 'names' | 'posting', body: unknown, message: string, method: 'PUT' | 'DELETE' = 'PUT') {
  isBusy.value = true
  try {
    await call(method, `/members/${member.id}/${path}`, body)
    showMessage(message)
    linkingId.value = undefined
  } catch (e) {
    showMessage((e as Error).message, true)
  }
  await Promise.all([load(), path === 'names' ? loadLeague() : undefined, member.id === me.value?.id ? loadMe() : undefined])
  isBusy.value = false
}

const link = (member: Member, driverId: number) => change(member, 'driver', { driverId }, `${member.name} is now ${driverName(driverId)}`)
const unlink = (member: Member) => change(member, 'driver', { driverId: null }, `${member.name} has no driver profile any more`)

const explanation: Record<Permission, string> = {
  steward: 'Results, seasons, teams and drivers',
  editor: 'Articles',
  publisher: 'Publish from the broadcasting app',
  admin: 'Everything, also members and this site',
}

const postingName: Record<Posting, string> = { free: 'Right away', approval: 'After approval by an admin', blocked: 'Not at all' }

const setPermission = (member: Member, permission: Permission, isOn: boolean) =>
  change(member, 'permissions', { permissions: [...member.permissions.filter((p) => p !== permission), ...(isOn ? [permission] : [])] }, 'Saved')

const approve = (member: Member) => change(member, 'names', member.nameRequest, `${member.name} has new names`)
const reject = (member: Member) => change(member, 'names', undefined, `${member.name} keeps the old names`, 'DELETE')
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

      <section v-if="renaming.length > 0" class="panel waiting">
        <h2>Want other names</h2>
        <div v-for="member in renaming" :key="member.id" class="member">
          <p><strong>{{ member.name }}</strong> <span class="muted">({{ member.username }})</span> asks this for <RouterLink :to="`/drivers/${member.claim!.driverId}`">{{ driverName(member.claim!.driverId) }}</RouterLink>:</p>
          <dl>
            <div><dt>Display name</dt><dd>{{ driverName(member.claim!.driverId) }} → <strong>{{ member.nameRequest!.name }}</strong></dd></div>
            <div><dt>Nickname</dt><dd>{{ league.drivers.get(member.claim!.driverId)?.nickname ?? 'none' }} → <strong>{{ member.nameRequest!.nickname ?? 'none' }}</strong></dd></div>
          </dl>
          <div class="row">
            <button class="button primary" :disabled="isBusy" @click="approve(member)">Approve</button>
            <button class="button danger" :disabled="isBusy" @click="reject(member)">Reject</button>
          </div>
          <p class="muted small">Do you want something else? Then open the driver to change the names yourself, and reject this.</p>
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
            <fieldset class="field">
              <legend>Permissions</legend>
              <p v-if="member.isOwner">Owner, always admin</p>
              <template v-else>
                <!-- An admin can do all of it, also what isn't ticked. -->
                <label v-for="permission in permissions" :key="permission" class="check">
                  <input
                    type="checkbox"
                    :checked="isAllowed(member.permissions, permission)"
                    :disabled="isBusy || (permission !== 'admin' && member.permissions.includes('admin'))"
                    @change="setPermission(member, permission, ($event.target as HTMLInputElement).checked)"
                  />
                  <span>{{ permissionName[permission] }} <span class="muted small">{{ explanation[permission] }}</span></span>
                </label>
              </template>
            </fieldset>
            <label class="field posting">
              <span>Can post race reports</span>
              <select class="input" :value="member.posting" :disabled="isBusy" @change="change(member, 'posting', { posting: ($event.target as HTMLSelectElement).value }, 'Saved')">
                <option v-for="posting in postings" :key="posting" :value="posting">{{ postingName[posting] }}</option>
              </select>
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

dl {
  display: grid;
  gap: 0.3rem;
  margin: 0;
}

dt {
  color: var(--muted);
  font-size: 0.9rem;
}

dd {
  margin: 0;
  overflow-wrap: anywhere;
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

fieldset {
  gap: 0;
  align-content: start;
  margin: 0;
  padding: 0;
  border: 0;
}

fieldset .small {
  display: block;
  line-height: 1.2;
}

legend {
  padding: 0;
  color: var(--muted);
  font-size: 0.9rem;
  font-weight: 500;
}

.controls > .field {
  align-content: start;
}
</style>

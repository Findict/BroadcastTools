<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import type { Member } from '../../../shared/league'
import { call } from '../../api'
import AppIcon from '../../components/AppIcon.vue'
import FlagIcon from '../../components/FlagIcon.vue'
import MemberDialog from '../../components/MemberDialog.vue'
import { countries } from '../../flags'
import { normalize, roleName } from '../../format'
import { loadLeague, loadMe, me, showMessage, useLeague } from '../../store'

const league = useLeague()
const members = ref<Member[]>()
const error = ref<string>()
const isBusy = ref(false)
/** Other pages can open a member right away. */
const editingId = ref(Number(useRoute().query.member) || undefined)
const editing = computed(() => members.value?.find((m) => m.id === editingId.value))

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
const joining = computed(() => members.value?.filter((m) => m.driverRequest) ?? [])
const renaming = computed(() => members.value?.filter((m) => m.claim && m.nameRequest) ?? [])
const taken = computed(() => members.value?.flatMap((m) => m.claim?.driverId ?? []) ?? [])
const driverName = (id: number) => league.value.drivers.get(id)?.name ?? 'Unknown driver'
const since = (seconds: number) => new Date(seconds * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

async function change(member: Member, path: 'driver' | 'names' | 'new-driver', body: unknown, message: string, method: 'PUT' | 'DELETE' = 'PUT') {
  isBusy.value = true
  try {
    await call(method, `/members/${member.id}/${path}`, body)
    showMessage(message)
  } catch (e) {
    showMessage((e as Error).message, true)
  }
  await Promise.all([load(), path !== 'driver' ? loadLeague() : undefined, loadMe()])
  isBusy.value = false
}

const link = (member: Member, driverId: number) => change(member, 'driver', { driverId }, `${member.name} is now ${driverName(driverId)}`)
const unlink = (member: Member) => change(member, 'driver', { driverId: null }, `${member.name} has no driver profile any more`)

function close() {
  editingId.value = undefined
  void load()
}

// There can be hundreds of them.

const PAGE = 50
const search = ref('')
const filter = ref<keyof typeof filters>('all')
const shown = ref(PAGE)
watch([search, filter], () => (shown.value = PAGE))

const filters = {
  all: { name: 'Everyone', has: () => true },
  steward: { name: 'Stewards', has: (m: Member) => m.roles.includes('steward') },
  broadcaster: { name: 'Broadcasters', has: (m: Member) => m.roles.includes('broadcaster') },
  editor: { name: 'Editors', has: (m: Member) => m.roles.includes('editor') },
  admin: { name: 'Admins', has: (m: Member) => m.roles.includes('admin') },
  driver: { name: 'Drivers', has: (m: Member) => m.claim?.status === 'confirmed' },
  none: { name: 'No driver profile', has: (m: Member) => m.claim === null },
  restricted: { name: 'Restricted or banned', has: (m: Member) => m.posting !== 'free' },
}

const found = computed(() => {
  const wanted = normalize(search.value.trim())
  return (members.value ?? []).filter((m) => filters[filter.value].has(m) && normalize(`${m.name} ${m.username} ${m.claim ? driverName(m.claim.driverId) : ''}`).includes(wanted))
})

const addDriver = (member: Member) => change(member, 'new-driver', member.driverRequest, `${member.driverRequest!.name} is a driver now`)
const refuseDriver = (member: Member) => change(member, 'new-driver', undefined, `${member.name} gets no new driver`, 'DELETE')
const countryName = (code: string) => countries.find((c) => c.code === code)?.name ?? code

/** Drivers whose name looks a lot like it, as they may have been here before. */
function getSimilar(name: string) {
  const simplify = (text: string) => normalize(text).replace(/[^\p{L}\p{N}]/gu, '')
  const wanted = simplify(name)
  return league.value.data.drivers.filter((d) => {
    const own = simplify(d.name)
    return Math.min(own.length, wanted.length) >= 3 && (own.includes(wanted) || wanted.includes(own))
  }).slice(0, 5)
}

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

      <section v-if="joining.length > 0" class="panel waiting">
        <h2>New drivers</h2>
        <div v-for="member in joining" :key="member.id" class="member">
          <p><strong>{{ member.name }}</strong> <span class="muted">({{ member.username }})</span> wants to be a new driver:</p>
          <p class="row"><FlagIcon :code="member.driverRequest!.flagCode" /><strong>{{ member.driverRequest!.name }}</strong><span class="muted">{{ countryName(member.driverRequest!.flagCode) }}</span></p>
          <p v-if="getSimilar(member.driverRequest!.name).length > 0">Looks like: <template v-for="(d, i) in getSimilar(member.driverRequest!.name)" :key="d.id"><template v-if="i > 0">, </template><RouterLink :to="`/drivers/${d.id}`">{{ d.name }}</RouterLink></template></p>
          <div class="row">
            <button class="button primary" :disabled="isBusy" @click="addDriver(member)">Approve</button>
            <button class="button" :disabled="isBusy" @click="editingId = member.id">Link to an existing driver</button>
            <button class="button danger" :disabled="isBusy" @click="refuseDriver(member)">Reject</button>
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
        <div class="filters">
          <input v-model="search" type="search" class="input" placeholder="Search by name or driver" aria-label="Search" autocomplete="off" />
          <select v-model="filter" class="input" aria-label="Show">
            <option v-for="(f, key) in filters" :key="key" :value="key">{{ f.name }}</option>
          </select>
        </div>
        <ul>
          <li v-for="member in found.slice(0, shown)" :key="member.id">
            <img v-if="member.avatarUrl" :src="member.avatarUrl" alt="" loading="lazy" />
            <span v-else class="no-avatar" />
            <span class="name"><strong>{{ member.name }}</strong> <span class="muted small" :title="`Last here on ${since(member.lastLoginAt)}`">{{ member.username }}</span></span>
            <span class="driver small">
              <RouterLink v-if="member.claim" :to="`/drivers/${member.claim.driverId}`">{{ driverName(member.claim.driverId) }}</RouterLink>
              <span v-if="member.claim?.status === 'provisional'" class="muted"> (not confirmed)</span>
            </span>
            <span class="badges">
              <span v-if="member.id === me?.id" class="badge">You</span>
              <span v-for="role in member.roles" :key="role" class="badge lime">{{ roleName[role] }}</span>
              <span v-if="member.posting !== 'free'" class="badge out">{{ member.posting === 'blocked' ? 'Banned' : 'Restricted' }}</span>
            </span>
            <button class="button square" :aria-label="`Edit ${member.name}`" title="Edit" @click="editingId = member.id"><AppIcon name="edit" /></button>
          </li>
        </ul>
        <p v-if="found.length === 0" class="empty">Nobody found.</p>
        <p v-if="found.length > shown" class="padded"><button class="button" @click="shown += PAGE">Show more ({{ found.length - shown }} left)</button></p>
      </section>
      <MemberDialog v-if="editing" :key="editing.id" :member="editing" :taken="taken" @close="close" />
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

.filters {
  display: flex;
  gap: 0.75rem;
  padding: 0 1rem 1rem;
}

.filters > select {
  width: auto;
  max-width: 45%;
}

ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

/* On a phone the driver and the roles are below the name. */
li {
  display: grid;
  grid-template: 'avatar name button' auto 'avatar more button' auto / 1.75rem minmax(0, 1fr) auto;
  gap: 0 0.75rem;
  align-items: center;
  min-height: 3.25rem;
  padding: 0.25rem 1rem;
  border-top: 1px solid var(--line);
}

li > img,
.no-avatar {
  grid-area: avatar;
  width: 1.75rem;
  height: 1.75rem;
  background: var(--raised);
  border-radius: 50%;
}

.name {
  grid-area: name;
}

.name,
.driver {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.driver {
  grid-area: more;
}

.badges {
  display: flex;
  flex-wrap: wrap;
  grid-area: badges;
  gap: 0.25rem;
}

li > .button {
  grid-area: button;
}

@media (max-width: 47.99rem) {
  li:has(.badge) {
    grid-template: 'avatar name button' auto 'avatar more button' auto 'avatar badges button' auto / 1.75rem minmax(0, 1fr) auto;
  }

  li:not(:has(.badge)) > .badges {
    display: none;
  }
}

@media (min-width: 48rem) {
  li {
    grid-template: 'avatar name more badges button' auto / 1.75rem minmax(0, 3fr) minmax(0, 2fr) minmax(0, 3fr) auto;
    min-height: 2.75rem;
    padding-block: 0;
  }

  li > .button {
    min-height: 2.25rem;
  }
}
</style>

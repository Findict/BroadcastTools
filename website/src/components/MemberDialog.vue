<script setup lang="ts">
import { computed, ref } from 'vue'
import { roles, type Member, type Role } from '../../shared/league'
import { postings, type Posting } from '../../shared/stories'
import { call } from '../api'
import { roleName } from '../format'
import { loadMe, useLeague } from '../store'
import DriverPicker from './DriverPicker.vue'
import FormDialog from './FormDialog.vue'

/** Everything that an admin can change about a member. */
const props = defineProps<{ member: Member; taken: number[] }>()
const emit = defineEmits<{ close: [] }>()

const league = useLeague()
const own = ref<Role[]>([...props.member.roles])
const posting = ref(props.member.posting)
const driverId = ref(props.member.claim?.driverId ?? null)
const isPicking = ref(false)
const driverName = computed(() => (driverId.value === null ? undefined : league.value.drivers.get(driverId.value)?.name))
/** The last link was removed or changed here, so that one is free again. */
const others = computed(() => props.taken.filter((id) => id !== props.member.claim?.driverId || id === driverId.value))

const explanation: Record<Role, string> = {
  steward: 'Results, seasons, teams, drivers and steward reports, and publishing from the broadcasting app',
  broadcaster: 'Only publishing results from the broadcasting app',
  editor: 'Articles, reviewing those of drivers, and approving or flagging race reports',
  admin: 'Everything, also members and this site',
}
const postingName: Record<Posting, string> = { free: 'Right away', approval: 'Restricted: only after approval', blocked: "Banned: can't post, and can't write articles" }

async function submit() {
  // First what is most likely to be refused, as someone else can have this driver by now.
  if (driverId.value !== (props.member.claim?.driverId ?? null)) await call('PUT', `/members/${props.member.id}/driver`, { driverId: driverId.value })
  await call('PUT', `/members/${props.member.id}/access`, { roles: own.value, posting: posting.value })
  await loadMe()
}
</script>

<template>
  <FormDialog :title="member.name" :submit="submit" @close="emit('close')">
    <fieldset>
      <legend>Roles</legend>
      <p v-if="member.isOwner">Owner of the site, so always admin.</p>
      <template v-else>
        <!-- An admin has every role, also those that aren't ticked. -->
        <label v-for="role in roles" :key="role" class="check">
          <input v-if="role !== 'admin' && own.includes('admin')" type="checkbox" checked disabled />
          <input v-else v-model="own" type="checkbox" :value="role" />
          <span>{{ roleName[role] }} <span class="muted small">{{ explanation[role] }}</span></span>
        </label>
      </template>
    </fieldset>

    <div class="field">
      <span>Driver profile</span>
      <div class="row">
        <strong v-if="driverName">{{ driverName }}</strong>
        <span v-else class="muted">None</span>
        <span v-if="member.claim?.status === 'provisional' && member.claim.driverId === driverId" class="badge">Not confirmed</span>
        <button type="button" class="button" @click="isPicking = !isPicking">{{ isPicking ? 'Cancel' : driverName ? 'Change' : 'Link a driver' }}</button>
        <button v-if="driverName && !isPicking" type="button" class="button danger" @click="driverId = null">Remove</button>
      </div>
      <DriverPicker v-if="isPicking" :label="`Which driver is ${member.name}?`" button="Choose" :exclude="others" @pick="(d) => ((driverId = d.id), (isPicking = false))" />
      <p class="muted small">Whoever has a confirmed profile can change its names and nationality, and write race reports and articles.</p>
    </div>

    <label class="field">
      <span>Race reports go online</span>
      <select v-model="posting" class="input">
        <option v-for="value in postings" :key="value" :value="value">{{ postingName[value] }}</option>
      </select>
    </label>
  </FormDialog>
</template>

<style scoped>
fieldset {
  margin: 0;
  padding: 0;
  border: 0;
}

legend {
  padding: 0;
  color: var(--muted);
  font-size: 0.9rem;
  font-weight: 500;
}

fieldset .small {
  display: block;
  line-height: 1.2;
}

.check {
  padding: 0.3rem 0;
}
</style>

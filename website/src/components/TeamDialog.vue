<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import type { Team } from '../../shared/league'
import { call, logoUrl } from '../api'
import { useLeague } from '../store'
import FlagSelect from './FlagSelect.vue'
import FormDialog from './FormDialog.vue'
import TeamLogo from './TeamLogo.vue'

const props = defineProps<{ seasonId: number; team: Team | null }>()
const emit = defineEmits<{ close: [] }>()

const league = useLeague()
const form = reactive({ name: props.team?.name ?? '', color: props.team?.color ?? '#4fc3a5', flagCode: props.team?.flagCode ?? null, logoId: props.team?.logoId ?? null })
const isChoosing = ref(false)

/** Teams with the same name in other seasons, to take over how they looked. */
const earlier = computed(() => {
  const name = form.name.trim().toLowerCase()
  return name.length < 3 ? [] : league.value.data.teams.filter((t) => t.id !== props.team?.id && t.seasonId !== props.seasonId && t.name.toLowerCase().includes(name)).slice(0, 5)
})

const submit = () => call(props.team ? 'PUT' : 'POST', props.team ? `/teams/${props.team.id}` : '/teams', { ...form, seasonId: props.seasonId })
</script>

<template>
  <FormDialog :title="team ? 'Edit team' : 'New team'" :submit="submit" :remove="team ? () => call('DELETE', `/teams/${team!.id}`) : undefined" @close="emit('close')">
    <div class="fields">
      <label class="field wide"><span>Name</span><input v-model="form.name" class="input" required maxlength="100" autocomplete="off" /></label>
      <div v-if="!team && earlier.length > 0" class="wide row">
        <span class="muted small">Same look as in an earlier season:</span>
        <button v-for="t in earlier" :key="t.id" type="button" class="button" @click="Object.assign(form, { name: t.name, color: t.color ?? form.color, flagCode: t.flagCode, logoId: t.logoId })">
          <TeamLogo :team="t" size="1.8rem" />{{ league.getSeason(t.seasonId)?.season.shortName ?? t.name }}
        </button>
      </div>
      <FlagSelect v-model="form.flagCode" />
      <label class="field"><span>Colour</span><input v-model="form.color" class="input" type="color" /></label>
      <div class="field wide">
        <span>Logo</span>
        <div class="row">
          <TeamLogo :team="form" size="3.5rem" />
          <button type="button" class="button" @click="isChoosing = !isChoosing">{{ isChoosing ? 'Close' : 'Choose a logo' }}</button>
          <button v-if="form.logoId !== null" type="button" class="button" @click="form.logoId = null">No logo</button>
        </div>
      </div>
      <div v-if="isChoosing" class="wide logos">
        <button v-for="logo in league.data.logos" :key="logo.id" type="button" :title="[logo.name, logo.description].filter(Boolean).join(', ')" :aria-pressed="form.logoId === logo.id" :style="{ background: form.color }" @click="form.logoId = logo.id">
          <img :src="logoUrl(logo.version)" :alt="logo.name" loading="lazy" />
        </button>
      </div>
    </div>
  </FormDialog>
</template>

<style scoped>
.logos {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(4rem, 1fr));
  gap: 0.5rem;
  max-height: 15rem;
  padding: 3px;
  overflow-y: auto;
}

.logos > button {
  aspect-ratio: 1;
  padding: 0.4rem;
  cursor: pointer;
  border: 0;
  border-radius: 0.4rem;
}

.logos > button[aria-pressed='true'] {
  outline: 3px solid var(--lime);
}

.logos img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}
</style>

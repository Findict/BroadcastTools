<script setup lang="ts">
import { computed, ref } from 'vue'
import { logoUrl } from '../api'
import { useLeague } from '../store'
import TeamLogo from './TeamLogo.vue'

/** Chooses one of the logos. The background shows how it looks there. */
const props = withDefaults(defineProps<{ label?: string; background?: string; noneText?: string }>(), { label: 'Logo', background: '#6d8288', noneText: 'No logo' })
const logoId = defineModel<number | null>({ required: true })

const league = useLeague()
const isChoosing = ref(false)
const look = computed(() => ({ color: props.background, logoId: logoId.value }))
</script>

<template>
  <div class="field wide">
    <span>{{ label }}</span>
    <div class="row">
      <slot v-if="logoId === null" name="none"><TeamLogo :team="look" size="3.5rem" /></slot>
      <TeamLogo v-else :team="look" size="3.5rem" />
      <button type="button" class="button" @click="isChoosing = !isChoosing">{{ isChoosing ? 'Close' : 'Choose a logo' }}</button>
      <button v-if="logoId !== null" type="button" class="button" @click="logoId = null">{{ noneText }}</button>
      <slot />
    </div>
  </div>
  <div v-if="isChoosing" class="wide logos">
    <button v-for="logo in league.data.logos" :key="logo.id" type="button" :title="[logo.name, logo.description].filter(Boolean).join(', ')" :aria-pressed="logoId === logo.id" :style="{ background }" @click="logoId = logo.id">
      <img :src="logoUrl(logo.version)" :alt="logo.name" loading="lazy" />
    </button>
  </div>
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

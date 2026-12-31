<script setup lang="ts">
import { computed } from 'vue'
import type { Team } from '../../shared/league'
import { logoUrl } from '../api'
import { useLeague } from '../store'

const props = defineProps<{ team: Pick<Team, 'color' | 'logoId'> | null; size?: string }>()

const league = useLeague()
const logo = computed(() => (props.team?.logoId ? league.value.logos.get(props.team.logoId) : undefined))
</script>

<template>
  <span class="logo" :class="{ none: !team }" :style="{ background: team?.color ?? undefined, ...(size ? { '--size': size } : {}) }" aria-hidden="true">
    <img v-if="logo" :src="logoUrl(logo.version)" alt="" loading="lazy" />
  </span>
</template>

<style scoped>
.logo {
  display: grid;
  flex: none;
  place-items: center;
  width: var(--size, 2.5rem);
  height: var(--size, 2.5rem);
  background: var(--raised);
  border-radius: 0.4rem;
}

.none {
  background: none;
  border: 1px dashed rgb(143 214 193 / 30%);
}

img {
  width: 80%;
  height: 80%;
  object-fit: contain;
}
</style>

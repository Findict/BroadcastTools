<script setup lang="ts">
import { computed } from 'vue'
import type { Team } from '../../shared/league'
import { logoUrl } from '../api'
import { useLeague } from '../store'

/** Without a team it is a reserve driver, with the same sign as in the broadcast (ReserveToken.razor). */
const props = defineProps<{ team: Pick<Team, 'color' | 'logoId'> | null; size?: string }>()

const league = useLeague()
const logo = computed(() => (props.team?.logoId ? league.value.logos.get(props.team.logoId) : undefined))
</script>

<template>
  <span class="logo" :style="{ background: team?.color ?? undefined, ...(size ? { '--size': size } : {}) }" :class="{ none: !team }" aria-hidden="true">
    <!-- A drawing, because a letter in a text line ends up a pixel too high or too low. -->
    <svg v-if="!team" viewBox="0 0 28 28"><circle cx="14" cy="14" r="13" /><text x="14" y="20.3">R</text></svg>
    <img v-else-if="logo" :src="logoUrl(logo.version)" alt="" loading="lazy" />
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
}

svg {
  width: 85%;
  height: 85%;
}

circle {
  fill: black;
  stroke: white;
  stroke-width: 2;
}

text {
  fill: white;
  font: bold 17.6px Arial, sans-serif;
  text-anchor: middle;
}

img {
  width: 80%;
  height: 80%;
  object-fit: contain;
}
</style>

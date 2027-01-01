<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'
import type { Team } from '../../shared/league'
import FlagIcon from './FlagIcon.vue'
import TeamLogo from './TeamLogo.vue'

/** One line of a standing or a race result. */
defineProps<{
  position?: number | string
  name: string
  /** Leave out when this list has no flags at all, null for someone without one. */
  flagCode?: string | null
  /** Leave out to show no logo at all, null for a reserve driver. */
  team?: Team | null
  sub?: string | null
  value?: number | string
  valueLabel?: string
  to?: RouteLocationRaw
  isMine?: boolean
}>()
</script>

<template>
  <div class="rank" :class="{ mine: isMine, first: position === 1, linked: to }">
    <span v-if="position !== undefined" class="position">{{ position }}</span>
    <TeamLogo v-if="team !== undefined" :team="team" />
    <span class="who">
      <span class="name"><RouterLink v-if="to" :to="to" class="cover">{{ name }}</RouterLink><span v-else>{{ name }}</span><slot name="note" /><span v-if="isMine" class="badge lime">You</span></span>
      <span v-if="sub" class="sub">{{ sub }}</span>
    </span>
    <span class="tags"><slot /></span>
    <!-- Also without a flag, so the others stay right below each other. -->
    <span v-if="flagCode !== undefined" class="flag"><FlagIcon :code="flagCode" /></span>
    <span v-if="$slots.actions" class="tags actions"><slot name="actions" /></span>
    <span v-if="value !== undefined" class="value">{{ value }}<small v-if="valueLabel">{{ valueLabel }}</small></span>
  </div>
</template>

<style scoped>
.rank {
  position: relative;
  display: flex;
  gap: 0.75rem;
  align-items: center;
  min-height: 3.5rem;
  padding: 0.45rem 1rem;
  border-top: 1px solid var(--line);
}

/* The whole row is the link, but it can still have other links and buttons in it. */
.cover {
  color: inherit;
  text-decoration: none;
}

.cover::after {
  position: absolute;
  inset: 0;
  content: '';
}

.cover:focus-visible {
  outline: 0;
}

.cover:focus-visible::after {
  outline: 2px solid var(--lime);
  outline-offset: -2px;
}

.actions {
  position: relative;
  z-index: 1;
}

.linked:hover {
  background: rgb(143 214 193 / 8%);
}

.mine {
  background: rgb(220 244 140 / 9%);
  box-shadow: inset 3px 0 var(--lime);
}

.position {
  flex: none;
  width: 1.9rem;
  color: var(--muted);
  font: italic 800 1.6rem/1 var(--heavy);
  text-align: center;
}

.first > .position {
  color: var(--gold);
}

.who {
  display: grid;
  flex: 1;
  min-width: 0;
  container: who / inline-size;
}

.name {
  display: flex;
  gap: 0.5rem;
  align-items: center;
  font-weight: 600;
}

.sub {
  color: var(--muted);
  font-size: 0.9rem;
}

.tags {
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem;
  justify-content: flex-end;
}

.flag {
  display: flex;
  flex: none;
  width: 1.5em;
  font-size: 1.5rem;
}

.tags:empty {
  display: none;
}

.value {
  flex: none;
  min-width: 2.2rem;
  font: italic 800 1.6rem/1 var(--heavy);
  text-align: right;
}

.value > small {
  display: block;
  color: var(--muted);
  font: 500 0.75rem/1.2 Barlow, system-ui, sans-serif;
}

/* Room for long names on a phone. */
@media (max-width: 30rem) {
  .rank {
    --size: 2.2rem;

    gap: 0.5rem;
    padding-inline: 0.75rem;
  }

  .position {
    width: 1.7rem;
  }

  .flag {
    font-size: 1.25rem;
  }

  /* More than one button leaves no room for the name. */
  .rank:has(> .actions > :nth-child(2)) {
    flex-wrap: wrap;
  }

  .actions:has(> :nth-child(2)) {
    flex-basis: 100%;
  }
}
</style>

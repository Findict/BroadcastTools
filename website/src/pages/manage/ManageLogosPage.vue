<script setup lang="ts">
import { ref } from 'vue'
import type { Logo } from '../../../shared/league'
import { logoUrl } from '../../api'
import AppIcon from '../../components/AppIcon.vue'
import LogoDialog from '../../components/LogoDialog.vue'
import { useLeague } from '../../store'

const league = useLeague()
const logo = ref<Logo | null>()
</script>

<template>
  <div class="page">
    <div class="spread">
      <div>
        <p class="crumb"><RouterLink to="/manage">Manage</RouterLink></p>
        <h1>Logos</h1>
      </div>
      <button class="button" @click="logo = null"><AppIcon name="plus" />New logo</button>
    </div>
    <ul>
      <li v-for="l in league.data.logos" :key="l.id">
        <button class="panel" @click="logo = l">
          <img :src="logoUrl(l.version)" alt="" loading="lazy" />
          <strong>{{ l.name }}</strong>
          <span class="muted small">{{ l.description }}</span>
        </button>
      </li>
    </ul>
    <LogoDialog v-if="logo !== undefined" :logo="logo" @close="logo = undefined" />
  </div>
</template>

<style scoped>
ul {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(8.5rem, 1fr));
  gap: 0.75rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

li > button {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  align-items: center;
  width: 100%;
  height: 100%;
  padding: 0.75rem;
  color: inherit;
  font: inherit;
  text-align: center;
  cursor: pointer;
}

li > button:hover {
  border-color: var(--teal);
}

img {
  width: 5rem;
  height: 5rem;
  padding: 0.4rem;
  object-fit: contain;
  background: #6d8288;
  border-radius: 0.4rem;
}
</style>

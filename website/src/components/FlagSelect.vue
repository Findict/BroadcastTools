<script setup lang="ts">
import { countries } from '../flags'
import FlagIcon from './FlagIcon.vue'

const code = defineModel<string | null>({ required: true })
defineProps<{ label?: string; /** What it says without a choice. */ empty?: string }>()
</script>

<template>
  <label class="field">
    <span>{{ label ?? 'Country' }}</span>
    <span class="choice">
      <select v-model="code" class="input">
        <option :value="null">{{ empty ?? 'None' }}</option>
        <option v-for="country in countries" :key="country.code" :value="country.code">{{ country.name }}</option>
      </select>
      <FlagIcon :code="code" class="flag" />
    </span>
  </label>
</template>

<style scoped>
.choice {
  display: flex;
  gap: 0.6rem;
  align-items: center;
}

/* Almost as high as the list next to it. */
.flag {
  font-size: 2.1rem;
}
</style>

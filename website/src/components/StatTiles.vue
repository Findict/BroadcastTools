<script setup lang="ts">
defineProps<{ stats: { label: string; value: string | number; detail?: string | null; isGold?: boolean }[] }>()
</script>

<template>
  <dl>
    <div v-for="stat in stats" :key="stat.label">
      <dt>{{ stat.label }}</dt>
      <dd :class="{ gold: stat.isGold }">{{ stat.value }}</dd>
      <dd v-if="stat.detail" class="detail">{{ stat.detail }}</dd>
    </div>
  </dl>
</template>

<style scoped>
dl {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(6.5rem, 1fr));
  gap: 0.6rem;
  margin: 0;
}

dl > div {
  display: flex;
  flex-direction: column;
  padding: 0.6rem 0.75rem;
  background: rgb(9 25 31 / 70%);
  border: 1px solid var(--line);
  border-radius: 0.6rem;
}

dt {
  color: #8fd6c1;
  font-size: 0.8rem;
  font-weight: 600;
}

dd {
  margin: 0;
  font: italic 800 2rem/1.05 var(--heavy);
}

.gold {
  color: var(--gold);
}

.detail {
  color: var(--muted);
  font: 400 0.8rem/1.25 Barlow, system-ui, sans-serif;
}
</style>

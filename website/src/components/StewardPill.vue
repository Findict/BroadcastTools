<script setup lang="ts">
import AppIcon from './AppIcon.vue'

/** Under investigation, or the penalty. Goes behind the name of a driver, and is never higher than that name. */
defineProps<{ text: string; isPenalty?: boolean }>()
</script>

<template>
  <span class="badge pill" :class="{ penalty: isPenalty }" :title="text"><AppIcon name="alert" width="15" height="15" stroke-width="2.4" /><span>{{ text }}</span></span>
</template>

<style scoped>
.pill {
  display: inline-flex;
  flex: 0 1 auto;
  gap: 0.35rem;
  align-items: center;
  min-width: 0;
  max-width: 100%;
  padding-left: 0.3rem;
  color: #2e2003;
  background: var(--gold);
}

.pill > span {
  overflow: hidden;
  text-overflow: ellipsis;
}

.penalty {
  color: #fff;
  background: #c9342a;
}
</style>

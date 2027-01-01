<script setup lang="ts">
defineProps<{ name: string }>()

const paths: Record<string, string> = {
  home: 'M3 11 12 3l9 8M5.5 9.5V20h4.5v-6h4v6h4.5V9.5',
  trophy: 'M7 4h10v5a5 5 0 0 1-10 0V4ZM7 5H3.5v1.5A3.5 3.5 0 0 0 7 10M17 5h3.5v1.5A3.5 3.5 0 0 1 17 10M12 14v4M8 20h8M9.5 20c0-1.5 1-2 2.5-2s2.5.5 2.5 2',
  helmet: 'M3.5 14a8.5 8.5 0 0 1 17-1v5a2 2 0 0 1-2 2h-6L10 17H5.5a2 2 0 0 1-2-2v-1ZM20.3 11H13a2 2 0 0 0-2 2v0a2 2 0 0 0 2 2h7.5',
  article: 'M4.500 5h11.500v13a1.500 1.500 0 0 0 1.500 1.500H6A1.500 1.500 0 0 1 4.500 18V5ZM16 9h3.500v9a1.500 1.500 0 0 1-3 0M7.500 8.500H13M7.500 12H13M7.500 15.500h3.500',
  person: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4.5 20.5c.6-3.6 3.6-5.5 7.500-5.500s6.900 1.900 7.500 5.500',
  edit: 'M4 20l1-4.500L16.500 4 20 7.500 8.500 19 4 20ZM14 6.500 17.500 10',
  up: 'M6 14.500 12 8.500l6 6',
  down: 'M6 9.500l6 6 6-6',
  left: 'M14.500 6 8.500 12l6 6',
  right: 'M9.500 6l6 6-6 6',
  close: 'M6 6l12 12M18 6 6 18',
  plus: 'M12 5v14M5 12h14',
  calendar: 'M5 6h14a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1ZM4 10.500h16M8 3.500V8M16 3.500V8',
  play: 'M8 5.500v13l10.500-6.500L8 5.500Z',
  download: 'M12 4v11M7 10.500l5 5 5-5M5 20h14',
  share: 'M12 15V4M7.500 8 12 3.500 16.500 8M6 12v7.500h12V12',
  card: 'M4.500 5.500h15a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1v-11a1 1 0 0 1 1-1ZM7 15.500h4M7 9h5M16 9h1.500',
  alert: 'M12 20.500a8.500 8.500 0 1 0 0-17 8.500 8.500 0 0 0 0 17ZM12 7.500v5M12 16.300v.1',
  search: 'M10.500 17a6.500 6.500 0 1 0 0-13 6.500 6.500 0 0 0 0 13ZM15.500 15.500 20.500 20.500',
}
</script>

<template>
  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="paths[name]" /></svg>
</template>

<style scoped>
svg {
  flex: none;
}
</style>

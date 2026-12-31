<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import type { Career } from '../../shared/standings'
import { drawCard } from '../card'
import { download } from '../download'
import AppDialog from './AppDialog.vue'
import AppIcon from './AppIcon.vue'

const props = defineProps<{ career: Career }>()
const emit = defineEmits<{ close: [] }>()

const picture = ref<Blob>()
const url = ref<string>()
const error = ref(false)
const name = computed(() => props.career.driver.name)
const file = computed(() => picture.value && new File([picture.value], `${name.value}.png`, { type: 'image/png' }))
/** Mostly on phones: straight to Discord or WhatsApp. */
const canShare = computed(() => file.value !== undefined && navigator.canShare?.({ files: [file.value] }))

onMounted(async () => {
  try {
    const canvas = await drawCard(props.career)
    picture.value = await new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject()), 'image/png'))
    url.value = URL.createObjectURL(picture.value)
  } catch {
    error.value = true
  }
})
onUnmounted(() => url.value && URL.revokeObjectURL(url.value))

// Closing the list of apps counts as an error, which is fine.
const share = () => navigator.share({ files: [file.value!] }).catch(() => undefined)
</script>

<template>
  <AppDialog title="Driver card" @close="emit('close')">
    <img v-if="url" :src="url" :alt="`The driver card of ${name}`" />
    <p v-else class="muted" role="status">{{ error ? 'The card could not be made. Please try again.' : 'Making the card…' }}</p>
    <div v-if="picture" class="row">
      <button class="button primary" @click="download(picture, `${name}.png`)"><AppIcon name="download" />Download</button>
      <button v-if="canShare" class="button" @click="share"><AppIcon name="share" />Share</button>
    </div>
  </AppDialog>
</template>

<style scoped>
img {
  display: block;
  width: 100%;
}
</style>

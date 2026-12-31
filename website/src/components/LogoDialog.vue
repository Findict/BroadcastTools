<script setup lang="ts">
import { computed, onUnmounted, reactive, ref } from 'vue'
import type { Logo } from '../../shared/league'
import { call, logoUrl } from '../api'
import { plural } from '../format'
import { showMessage, useLeague } from '../store'
import FormDialog from './FormDialog.vue'

const props = defineProps<{ logo: Logo | null }>()
const emit = defineEmits<{ close: []; added: [id: number] }>()

/** The site shows logos small, so there is no need to send large pictures to phones. */
const SIZE = 192

const league = useLeague()
const form = reactive({ name: props.logo?.name ?? '', description: props.logo?.description ?? '' })
const image = ref<Blob>()
const preview = ref(props.logo ? logoUrl(props.logo.version) : '')
const usedBy = computed(() => {
  const count = (rows: { logoId: number | null }[]) => rows.filter((r) => r.logoId === props.logo?.id).length
  const { teams, seasons } = league.value.data
  return [count(seasons) && plural(count(seasons), 'season'), count(teams) && plural(count(teams), 'team')].filter(Boolean).join(' and ')
})
const isOfSite = computed(() => props.logo !== null && league.value.data.site.logoId === props.logo.id)

const forget = () => image.value && URL.revokeObjectURL(preview.value)
onUnmounted(forget)

async function onFile(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file) return
  try {
    const picture = new Image()
    const url = URL.createObjectURL(file)
    picture.src = url
    await picture.decode().finally(() => URL.revokeObjectURL(url))

    const scale = Math.min(1, SIZE / Math.max(picture.naturalWidth, picture.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(picture.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(picture.naturalHeight * scale))
    const context = canvas.getContext('2d')!
    context.imageSmoothingQuality = 'high'
    context.drawImage(picture, 0, 0, canvas.width, canvas.height)

    const small = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
    if (!small) throw new Error()
    forget()
    image.value = small
    preview.value = URL.createObjectURL(small)
    if (!form.name) form.name = file.name.replace(/\.\w+$/, '')
  } catch {
    showMessage('This file is not a picture that your browser can read.', true)
  }
}

async function submit() {
  if (props.logo) return call('PUT', `/logos/${props.logo.id}`, form)
  if (!image.value) throw new Error('Choose a picture first.')
  emit('added', (await call<{ id: number }>('POST', `/logos?${new URLSearchParams(form)}`, image.value)).id)
}
</script>

<template>
  <FormDialog
    :title="logo ? 'Edit logo' : 'New logo'"
    :submit="submit"
    :remove="logo ? () => call('DELETE', `/logos/${logo!.id}`) : undefined"
    :remove-question="`Are you sure? ${usedBy ? `${usedBy} will have no logo then. ` : ''}${isOfSite ? 'The title of this site gets its original logo back. ' : ''}This can't be undone.`"
    @close="emit('close')"
  >
    <div class="fields">
      <div class="wide row">
        <img v-if="preview" :src="preview" alt="" />
        <label v-if="!logo" class="field"><span>Picture, preferably square with a transparent background</span><input type="file" accept="image/*" class="input" @change="onFile" /></label>
      </div>
      <label class="field"><span>Name</span><input v-model="form.name" class="input" required maxlength="100" autocomplete="off" /></label>
      <label class="field"><span>Description</span><input v-model="form.description" class="input" maxlength="200" placeholder="The years it was used" autocomplete="off" /></label>
    </div>
  </FormDialog>
</template>

<style scoped>
img {
  width: 5rem;
  height: 5rem;
  padding: 0.4rem;
  object-fit: contain;
  background: #6d8288;
  border-radius: 0.4rem;
}
</style>

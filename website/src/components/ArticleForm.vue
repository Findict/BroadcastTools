<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { MAX_ARTICLE, MAX_TITLE, type Subject } from '../../shared/articles'
import { pictureUrl } from '../api'
import { shrinkPicture } from '../picture'
import { showMessage, useLeague } from '../store'
import { describeSubject } from '../subjects'
import AppIcon from './AppIcon.vue'
import SubjectDialog from './SubjectDialog.vue'
import TextEditor from './TextEditor.vue'

/** Everything that someone writes in an article. There is room for more at the side. */
const props = defineProps<{ /** Of the picture that is there already. */ pictureVersion: string | null }>()
const form = defineModel<{ title: string; text: string; about: Subject[] }>({ required: true })
/** A new picture, or null to remove the one that is there. */
const picture = defineModel<Blob | null>('picture')

/** Wide enough for a sharp picture above an article. */
const PICTURE_SIZE = 1600

const league = useLeague()
const isChoosing = ref(false)
const about = computed(() => form.value.about.map((s) => describeSubject(league.value, s)).filter((s) => s !== undefined))

const ownUrl = ref('')
const forget = () => URL.revokeObjectURL(ownUrl.value)
watch(picture, (blob) => {
  forget()
  ownUrl.value = blob ? URL.createObjectURL(blob) : ''
})
onUnmounted(forget)
const preview = computed(() => ownUrl.value || (picture.value !== null && props.pictureVersion ? pictureUrl(props.pictureVersion) : ''))

async function onFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  try {
    picture.value = await shrinkPicture(file, PICTURE_SIZE, 'image/jpeg')
  } catch {
    showMessage('This file is not a picture that your browser can read.', true)
  }
  input.value = ''
}
</script>

<template>
  <div class="layout">
    <section class="panel padded stack">
      <label class="field"><span>Title</span><input v-model="form.title" class="input" required :maxlength="MAX_TITLE" autocomplete="off" /></label>
      <TextEditor v-model="form.text" label="Text" :maxlength="MAX_ARTICLE" :rows="20" has-pictures />
    </section>
    <section class="panel padded stack">
      <div class="field">
        <span>Picture at the top</span>
        <img v-if="preview" :src="preview" alt="" />
        <div class="row">
          <label class="button">{{ preview ? 'Another picture' : 'Choose a picture' }}<input type="file" accept="image/*" class="hidden" @change="onFile" /></label>
          <button v-if="preview" type="button" class="button" @click="picture = pictureVersion ? null : undefined">Remove</button>
        </div>
      </div>
      <div class="field">
        <span>About</span>
        <ul v-if="about.length > 0">
          <li v-for="s in about" :key="s.key">
            <span>{{ s.name }}<span class="muted small">{{ s.sub }}</span></span>
            <button type="button" class="button square" :aria-label="`Remove ${s.name}`" @click="form.about = form.about.filter((x) => x.type !== s.type || x.id !== s.id)"><AppIcon name="close" /></button>
          </li>
        </ul>
        <div><button type="button" class="button" @click="isChoosing = true">{{ about.length > 0 ? 'Change' : 'Choose' }}</button></div>
        <span class="small">Races, drivers, seasons and steward reports. The article is also shown on their pages.</span>
      </div>
      <slot />
    </section>
    <SubjectDialog v-if="isChoosing" v-model="form.about" @close="isChoosing = false" />
  </div>
</template>

<style scoped>
.layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1.5rem;
  align-items: start;
}

@media (min-width: 60rem) {
  .layout {
    grid-template-columns: minmax(0, 1fr) 20rem;
  }
}

ul {
  display: grid;
  gap: 0.4rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

li {
  display: flex;
  gap: 0.6rem;
  align-items: center;
  padding: 0.3rem 0.3rem 0.3rem 0.75rem;
  background: #0c1d24;
  border-radius: 0.6rem;
}

li > span {
  display: grid;
  flex: 1;
  min-width: 0;
}

img {
  width: 100%;
  max-width: 24rem;
  border-radius: 0.4rem;
}

label.button:focus-within {
  outline: 2px solid var(--lime);
  outline-offset: 2px;
}
</style>

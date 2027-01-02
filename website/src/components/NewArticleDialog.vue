<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { MAX_TITLE } from '../../shared/articles'
import { call } from '../api'
import FormDialog from './FormDialog.vue'

/** Starts an article with only a title, and opens it. Editors publish theirs without a review. */
const props = defineProps<{ isEditor?: boolean }>()
const emit = defineEmits<{ close: [] }>()

const router = useRouter()
const title = ref('')

let added = 0
const add = async () => (added = (await call<{ id: number }>('POST', props.isEditor ? '/articles' : '/me/articles', { title: title.value })).id)

function onClose() {
  emit('close')
  if (added) void router.push(`${props.isEditor ? '/manage' : '/me'}/articles/${added}`)
}
</script>

<template>
  <FormDialog title="New article" button="Start writing" :submit="add" @close="onClose">
    <label class="field"><span>Title</span><input v-model="title" class="input" required :maxlength="MAX_TITLE" autocomplete="off" /></label>
    <p v-if="!isEditor" class="small muted">Only you can see it until you send it to the editors. It goes online once you both agree on a version.</p>
  </FormDialog>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import type { Subject } from '../../shared/articles'
import { MAX_NOTE, type ArticleContent, type Review } from '../../shared/reviews'
import { getIntro } from '../../shared/text'
import { call, pictureUrl } from '../api'
import { formatMoment, loadArticles } from '../articles'
import AppIcon from '../components/AppIcon.vue'
import ArticleForm from '../components/ArticleForm.vue'
import FormDialog from '../components/FormDialog.vue'
import RichText from '../components/RichText.vue'
import VersionDiff from '../components/VersionDiff.vue'
import { sendMessages } from '../messages'
import { savePreview } from '../preview'
import { describeReview, stepText } from '../reviews'
import { isMeLoaded, loadMe, may, me, save } from '../store'

/** An article by a driver, which goes back and forth until the driver and an editor agree. See api/reviews.ts. */
const props = defineProps<{ id: number; isEditor?: boolean }>()

const router = useRouter()
const path = computed(() => `${props.isEditor ? '/reviews' : '/me/articles'}/${props.id}`)

const review = ref<Review>()
const error = ref<string>()
const form = ref({ title: '', text: '', about: [] as Subject[] })
const picture = ref<Blob | null>()
/** As a driver: who is still named. */
const credits = ref<number[]>([])
/** As an editor: whether they want to be named. */
const wantsCredit = ref(false)
const isBusy = ref(false)
const tab = ref<'article' | 'theirs' | 'mine'>('article')
const note = ref('')
/** What is asked in a window. */
const dialog = ref<'send' | 'reject' | 'cancel' | 'delete' | 'claim' | 'reopen' | 'release'>()

function fill(content: ArticleContent) {
  form.value = { title: content.title, text: content.text, about: [...content.about] }
  credits.value = [...content.credits]
  wantsCredit.value = content.credits.includes(me.value!.id)
  picture.value = undefined
  pictureVersion.value = content.pictureVersion
}
const pictureVersion = ref<string | null>(null)

const current = computed<ArticleContent>(() => ({
  title: form.value.title.trim(),
  text: form.value.text.trim(),
  about: form.value.about,
  pictureVersion: picture.value === null ? null : pictureVersion.value,
  credits: props.isEditor ? [...(review.value?.latest?.credits ?? []).filter((id) => id !== me.value!.id), ...(wantsCredit.value ? [me.value!.id] : [])] : credits.value,
}))

function isSame(a: ArticleContent, b: ArticleContent) {
  const key = (c: ArticleContent) => JSON.stringify([c.title, c.text, c.about.map((s) => `${s.type} ${s.id}`).sort(), c.pictureVersion, c.credits.toSorted((x, y) => x - y)])
  return key(a) === key(b)
}

/** Different from what is on the server. */
const isUnsaved = computed(() => review.value?.isMine === true && (!!picture.value || !isSame(current.value, review.value)))
/** Different from what the other side has. */
const isChanged = computed(() => review.value?.isMine === true && review.value.latest !== null && (!!picture.value || !isSame(current.value, review.value.latest)))

const newPicture = ref('')
watch(picture, (blob) => {
  URL.revokeObjectURL(newPicture.value)
  newPicture.value = blob ? URL.createObjectURL(blob) : ''
})
onUnmounted(() => URL.revokeObjectURL(newPicture.value))

async function load(opensChanges = false) {
  try {
    const found = await call<Review>('GET', path.value)
    review.value = found
    fill(found)
    if (opensChanges) tab.value = found.isMine && found.previous ? 'theirs' : 'article'
  } catch (e) {
    review.value = undefined
    error.value = (e as Error).message
  }
}
watch(
  [isMeLoaded, path],
  () => {
    review.value = error.value = undefined
    if (isMeLoaded.value && me.value) void load(true)
  },
  { immediate: true },
)
watch(isChanged, (is) => {
  if (!is && tab.value === 'mine') tab.value = 'article'
})

// Who did what

const versions = computed(() => review.value!.steps.filter((s) => s.action === 'submitted' || s.action === 'returned'))
/** Who made the last version. */
const maker = computed(() => versions.value.at(-1))
const lastStep = computed(() => review.value!.steps.at(-1))
const isOwn = computed(() => review.value!.authorId === me.value!.id)

function nameOf(userId: number | null) {
  if (userId === me.value!.id) return 'You'
  return review.value!.steps.find((s) => s.userId === userId && s.name)?.name ?? (userId === review.value!.editorId ? review.value!.editor : null) ?? 'Someone'
}
/** Everyone who ever sent a version back, whether they are named or not. */
const editors = computed(() => [...new Set(review.value!.steps.filter((s) => s.action === 'returned').map((s) => (s.userId === me.value!.id ? 'you' : nameOf(s.userId))))])

const status = computed(() => {
  const { status, editor, author, willBePosted } = review.value!
  const discord = willBePosted ? ' Publishing it also posts a message in Discord.' : ''
  if (props.isEditor) {
    if (status === 'submitted') return isOwn.value ? 'You are an editor, so your own article needs no review.' : 'Claim it to change it, publish it or send it back.'
    if (status === 'claimed') return review.value!.isMine ? `Publish it as it is, or make changes and send it back to ${author}.${discord}` : `${editor ?? 'Another editor'} is reviewing this article.`
    if (status === 'returned') return `${author} has to agree with the last version, or send it back.`
    return 'Everyone can read this article.'
  }
  if (status === 'submitted') return 'The editors have your article. Nobody has claimed it yet.'
  if (status === 'claimed') return `${editor ?? 'An editor'} is reviewing your article.`
  if (status === 'returned') return `${editor ?? 'An editor'} sent it back to you. Accept this version to publish it, or make changes and send it to the editors again.${discord}`
  if (status === 'published') return 'Everyone can read this article. Ask an editor if something has to change.'
  return lastStep.value?.action === 'rejected' ? 'An editor did not accept this article. You can change it and try again.' : 'Only you can see this until you send it to the editors.'
})
const badge = computed(() => describeReview({ ...review.value!, lastAction: lastStep.value?.action ?? null }, props.isEditor ? me.value!.id : undefined))
/** What the other side wrote with it. */
const message = computed(() => (lastStep.value?.note && lastStep.value.userId !== me.value!.id ? lastStep.value : undefined))

// Doing something

/** Saves the form. When it is ready, it goes to the other side. */
async function store(isReady: boolean) {
  const wanted = current.value
  const version = picture.value ? (await call<{ version: string }>('POST', `${path.value}/pictures`, picture.value)).version : wanted.pictureVersion
  await call('PUT', path.value, { ...wanted, pictureVersion: version, wantsCredit: wantsCredit.value, isReady, note: isReady ? note.value : null, revision: review.value!.revision })
  if (isReady && props.isEditor) await prepare({ ...wanted, pictureVersion: version })
}

const act = (action: string) => call('POST', `${path.value}/${action}`, { revision: review.value!.revision, note: note.value })

/** Makes the picture for Discord and others. Also before the driver agrees, as a driver can't do this. */
const prepare = ({ title, text, about, pictureVersion }: ArticleContent) =>
  savePreview(`/articles/${props.id}`, { type: 'article', article: { id: props.id, title, intro: getIntro(text), about, pictureVersion, authorDriverId: review.value!.authorDriverId, publishedAt: null, isByDriver: true } })

async function refresh(opensChanges: boolean) {
  await Promise.all([load(opensChanges), loadMe()])
}

async function saveDraft() {
  isBusy.value = true
  if (await save(() => store(false), 'Saved')) await refresh(false)
  isBusy.value = false
}

async function publish() {
  isBusy.value = true
  const isDone = await save(async () => {
    if (props.isEditor) await prepare(review.value!.latest!)
    await act(props.isEditor ? 'publish' : 'accept')
  }, 'Everyone can read this article now')
  if (isDone) {
    await Promise.all([loadArticles(), loadMe()])
    if (props.isEditor) void sendMessages()
    fill(review.value!)
    await router.push(`/articles/${props.id}`)
  }
  isBusy.value = false
}

/** What the button in the window does. */
const submitDialog = async () => {
  if (dialog.value === 'send') await store(true)
  else if (dialog.value === 'delete') await call('DELETE', path.value)
  else await act(dialog.value!)
  if (dialog.value === 'reopen') await loadArticles()
  // The driver can have asked for a message about it.
  if (props.isEditor) void sendMessages()
}

/** Only after something was done, and not when the window is just closed. */
let isDone = false
async function onClose() {
  const action = dialog.value
  dialog.value = undefined
  note.value = ''
  if (!isDone) return
  isDone = false
  if (action === 'delete' || action === 'reject' || (props.isEditor && action === 'send')) {
    fill(review.value!)
    await loadMe()
    await router.push(props.isEditor ? '/manage/articles' : '/me')
  } else await refresh(action === 'claim' || action === 'reopen')
}
const run = () => submitDialog().then(() => (isDone = true))

/** For a driver who became an editor after writing this. */
const canSkip = computed(() => isOwn.value && may('writing') && review.value!.status !== 'claimed')
async function skipReview() {
  isBusy.value = true
  const own = `/me/articles/${props.id}`
  const isDone = await save(async () => {
    if (isUnsaved.value) await store(false)
    const { revision } = await call<Review>('GET', own)
    await call('POST', `${own}/convert`, { revision })
  }, 'You can publish this article yourself now')
  if (isDone) {
    review.value = undefined
    await loadMe()
    await router.push(`/manage/articles/${props.id}`)
  }
  isBusy.value = false
}

async function claim() {
  isBusy.value = true
  await save(() => act('claim'), 'You are reviewing this article now')
  await refresh(true)
  isBusy.value = false
}

const dialogs = computed(() => {
  const author = review.value!.author
  return {
    send: props.isEditor
      ? { title: `Send it back to ${author}`, button: 'Send', text: `${author} sees what you changed, and can accept it or change it again.`, label: 'Message (optional)' }
      : { title: 'Send it to the editors', button: 'Send', text: 'An editor reads it, and publishes it or sends it back to you. You can’t change it in the meantime.', label: 'Message (optional)' },
    reject: { title: "Don't accept this article", button: "Don't accept", text: `It is not published, and goes back to the drafts of ${author}, who can change it and try again.`, label: 'Why?' },
    cancel: { title: 'Cancel publishing', button: 'Make it a draft again', text: 'The editors no longer see it, and only you can. You can send it again whenever you want.', label: '' },
    delete: { title: 'Delete this article', button: 'Delete', text: "This can't be undone.", label: '' },
    claim: { title: 'Take over this review', button: 'Take over', text: `${review.value!.editor ?? 'Another editor'} is working on it. Changes that were not sent to the driver yet are lost.`, label: '' },
    reopen: { title: 'Review it again', button: 'Take it offline', text: `It is taken offline, until you and ${author} agree on a new version.`, label: '' },
    release: { title: 'Let another editor do it', button: 'Let go', text: 'It goes back to the articles that wait for an editor. Your changes are lost.', label: '' },
  }
})

onBeforeRouteLeave(() => !isUnsaved.value || confirm('Your changes are not saved. Leave anyway?'))
</script>

<template>
  <p v-if="!isMeLoaded" class="muted" role="status">Loading…</p>
  <p v-else-if="!me" class="panel empty">Please <RouterLink to="/me">sign in</RouterLink> first.</p>
  <p v-else-if="error" class="panel empty">{{ error }}</p>
  <p v-else-if="!review" class="muted" role="status">Loading…</p>
  <form v-else class="page" @submit.prevent="saveDraft">
    <div>
      <p class="crumb"><RouterLink :to="isEditor ? '/manage/articles' : '/me'">{{ isEditor ? 'Articles' : 'My profile' }}</RouterLink></p>
      <div class="row">
        <h1>{{ review.title }}</h1>
        <span class="badge" :class="{ gold: review.isMine && review.status !== 'draft', lime: review.status === 'published', out: review.status === 'draft' && lastStep?.action === 'rejected' }">{{ badge }}</span>
      </div>
      <p class="muted">{{ status }}</p>
      <p class="muted small">By {{ review.author }}<template v-if="editors.length > 0"> · Worked on by {{ editors.join(', ') }}</template></p>
    </div>

    <blockquote v-if="message" class="panel padded">
      <p class="label">Message from {{ nameOf(message.userId) }}</p>
      <p class="note">{{ message.note }}</p>
    </blockquote>

    <div v-if="review.previous || isChanged" class="tabs" role="tablist">
      <button v-if="review.previous" type="button" role="tab" :aria-selected="tab === 'theirs'" @click="tab = 'theirs'">{{ maker?.userId === me.id ? 'Your last changes' : `Changes by ${nameOf(maker?.userId ?? null)}` }}</button>
      <button type="button" role="tab" :aria-selected="tab === 'article'" @click="tab = 'article'">{{ review.isMine ? 'Edit' : 'Article' }}</button>
      <button v-if="isChanged" type="button" role="tab" :aria-selected="tab === 'mine'" @click="tab = 'mine'">Your changes</button>
    </div>

    <VersionDiff v-if="tab === 'theirs' && review.previous" :older="review.previous" :newer="review.latest!" :name-of="nameOf" />
    <VersionDiff v-else-if="tab === 'mine' && isChanged" :older="review.latest!" :newer="current" :new-picture="newPicture" :name-of="nameOf" />
    <ArticleForm v-else-if="review.isMine" v-model="form" v-model:picture="picture" :picture-version="pictureVersion">
      <div v-if="isEditor" class="field">
        <span>Credit</span>
        <label class="check"><input v-model="wantsCredit" type="checkbox" :disabled="!review.canBeCredited && !wantsCredit" />Name me as editor</label>
        <span class="small">{{ review.canBeCredited ? `Shown below the title. ${review.author} has to agree with it.` : 'Only with a confirmed driver profile.' }}</span>
      </div>
      <div v-else-if="review.latest && review.latest.credits.length > 0" class="field">
        <span>Named as editor</span>
        <label v-for="userId in review.latest.credits" :key="userId" class="check"><input v-model="credits" type="checkbox" :value="userId" />{{ nameOf(userId) }}</label>
        <span class="small">Shown below the title. Without the check mark they are not named, if the editors agree.</span>
      </div>
    </ArticleForm>
    <article v-else class="panel">
      <img v-if="review.pictureVersion" :src="pictureUrl(review.pictureVersion)" alt="" />
      <p v-if="!review.text" class="empty">Nothing written yet.</p>
      <RichText class="body" :text="review.text" has-pictures />
      <p v-if="review.credits.length > 0" class="credits muted">Named as editor: {{ review.credits.map(nameOf).join(', ') }}</p>
    </article>

    <div class="stack">
      <div class="spread">
        <div class="row">
          <template v-if="isEditor && review.isMine">
            <button type="button" class="button danger" :disabled="isBusy" @click="dialog = 'reject'">Don't accept</button>
            <button type="button" class="button" :disabled="isBusy" @click="dialog = 'release'">Let go</button>
          </template>
          <button v-else-if="!isEditor && review.status === 'draft'" type="button" class="button danger" :disabled="isBusy" @click="dialog = 'delete'">Delete</button>
          <button v-else-if="!isEditor && (review.status === 'submitted' || review.status === 'returned')" type="button" class="button danger" :disabled="isBusy" @click="dialog = 'cancel'">Cancel publishing</button>
          <button v-if="isChanged" type="button" class="button" :disabled="isBusy" @click="fill(review.latest!)">Undo my changes</button>
        </div>
        <div class="row">
          <button v-if="canSkip" type="button" class="button" :disabled="isBusy" @click="skipReview">Continue without a review</button>
          <RouterLink v-if="review.status === 'published'" :to="`/articles/${id}`" class="button">Open the article</RouterLink>
          <template v-if="review.isMine">
            <button class="button" :disabled="isBusy || !isUnsaved">Save for later</button>
            <button type="button" class="button" :class="{ primary: review.status === 'draft' || isChanged }" :disabled="isBusy || !form.text.trim() || !form.title.trim()" @click="dialog = 'send'">{{ isEditor ? 'Send back to the driver' : 'Send to the editors' }}</button>
            <button v-if="review.status !== 'draft'" type="button" class="button" :class="{ primary: !isChanged }" :disabled="isBusy || isChanged" @click="publish">{{ isEditor ? 'Publish' : 'Accept and publish' }}</button>
          </template>
          <template v-else-if="isEditor && !isOwn">
            <button v-if="review.status === 'submitted'" type="button" class="button primary" :disabled="isBusy" @click="claim">Claim for review</button>
            <button v-else-if="review.status === 'claimed'" type="button" class="button" :disabled="isBusy" @click="dialog = 'claim'">Take over</button>
            <button v-else-if="review.status === 'published'" type="button" class="button" :disabled="isBusy" @click="dialog = 'reopen'">Review it again</button>
          </template>
        </div>
      </div>
      <p v-if="isChanged" class="muted small why">You made changes, so {{ isEditor ? review.author : 'an editor' }} has to agree with them first.</p>
    </div>

    <section v-if="review.steps.length > 0" class="panel">
      <h2>What happened so far</h2>
      <ol>
        <li v-for="step in review.steps.toReversed()" :key="step.id">
          <span><strong>{{ nameOf(step.userId) }}</strong> {{ stepText[step.action] }}</span>
          <span class="muted small">{{ formatMoment(step.at) }}</span>
          <span v-if="step.note" class="note">{{ step.note }}</span>
        </li>
      </ol>
    </section>
  </form>

  <FormDialog v-if="dialog" :title="dialogs[dialog].title" :button="dialogs[dialog].button" :submit="run" @close="onClose">
    <p>{{ dialogs[dialog].text }}</p>
    <label v-if="dialogs[dialog].label" class="field"><span>{{ dialogs[dialog].label }}</span><textarea v-model="note" class="input" rows="4" :maxlength="MAX_NOTE" :required="dialog === 'reject'" /></label>
    <template #other><button type="button" class="button" @click="onClose"><AppIcon name="left" />Back</button></template>
  </FormDialog>
</template>

<style scoped>
h1,
.note {
  overflow-wrap: anywhere;
}

.note {
  white-space: pre-wrap;
}

blockquote {
  margin: 0;
  border-color: var(--gold);
}

article > img {
  display: block;
  max-width: 100%;
  max-height: 24rem;
  margin: 0 auto;
}

.body {
  --text-width: 52rem;

  padding: 1.25rem 1rem;
  line-height: 1.6;
}

.credits {
  padding: 0 1rem 1.25rem;
}

.why {
  text-align: right;
}

ol {
  margin: 0;
  padding: 0;
  list-style: none;
}

li {
  display: flex;
  flex-wrap: wrap;
  gap: 0.1rem 0.75rem;
  justify-content: space-between;
  padding: 0.6rem 1rem;
  border-top: 1px solid var(--line);
}

li > .note {
  flex: 1 0 100%;
  color: var(--muted);
}

@media (min-width: 48rem) {
  .body {
    padding: 2rem;
  }
}
</style>

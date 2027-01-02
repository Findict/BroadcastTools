<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Subject } from '../../shared/articles'
import { diffText, diffWords, isSameLine, type DiffLine } from '../../shared/diff'
import type { ArticleContent } from '../../shared/reviews'
import { pictureUrl } from '../api'
import { useLeague } from '../store'
import { describeSubject } from '../subjects'

/** What changed between two versions of an article, as it was typed. */
const props = defineProps<{
  older: ArticleContent
  newer: ArticleContent
  /** A picture that is not on the server yet. */
  newPicture?: string
  /** What to call the user of a credit. */
  nameOf: (userId: number) => string
}>()

const league = useLeague()
const isComplete = ref(false)

const title = computed(() => diffWords(props.older.title, props.newer.title))
const lines = computed(() => diffText(props.older.text, props.newer.text))

/** The changed lines with one around them, and how many are left out in between. */
const shown = computed(() => {
  const all = lines.value
  const isNear = (i: number) => isComplete.value || [i - 1, i, i + 1].some((j) => all[j] && !isSameLine(all[j]))
  const result: (DiffLine | number)[] = []
  all.forEach((line, i) => {
    if (isNear(i)) result.push(line)
    else if (typeof result.at(-1) === 'number') (result[result.length - 1] as number)++
    else result.push(1)
  })
  return result
})
const isTextChanged = computed(() => lines.value.some((l) => !isSameLine(l)))

const nameSubject = (subject: Subject) => describeSubject(league.value, subject)?.name ?? 'Something that is not public'
/** What is only in the first list. */
const without = <T,>(a: T[], b: T[]) => a.filter((x) => !b.some((y) => JSON.stringify(x) === JSON.stringify(y)))
const plain = (content: ArticleContent) => content.about.map(({ type, id }) => ({ type, id }))

const lists = computed(() =>
  [
    { name: 'About', added: without(plain(props.newer), plain(props.older)).map(nameSubject), removed: without(plain(props.older), plain(props.newer)).map(nameSubject) },
    { name: 'Named as editor', added: without(props.newer.credits, props.older.credits).map(props.nameOf), removed: without(props.older.credits, props.newer.credits).map(props.nameOf) },
  ].filter((l) => l.added.length + l.removed.length > 0),
)

const pictures = computed(() => {
  const before = props.older.pictureVersion ? pictureUrl(props.older.pictureVersion) : ''
  const after = props.newPicture || (props.newer.pictureVersion ? pictureUrl(props.newer.pictureVersion) : '')
  return before === after ? undefined : { before, after }
})
const isTitleChanged = computed(() => !isSameLine(title.value))
const hasChanges = computed(() => isTitleChanged.value || isTextChanged.value || lists.value.length > 0 || pictures.value !== undefined)
const hasGaps = computed(() => lines.value.length > 0 && (isComplete.value || shown.value.some((s) => typeof s === 'number')))
</script>

<template>
  <section class="panel padded stack">
    <p v-if="!hasChanges" class="muted">Nothing was changed.</p>
    <template v-else>
      <p class="small muted legend"><ins>Green</ins> was added, <del>red</del> was removed.</p>
      <div v-if="isTitleChanged">
        <h3 class="label">Title</h3>
        <p class="line"><component :is="p.type === 'same' ? 'span' : p.type === 'added' ? 'ins' : 'del'" v-for="(p, i) in title" :key="i">{{ p.text }}</component></p>
      </div>
      <div v-for="list in lists" :key="list.name">
        <h3 class="label">{{ list.name }}</h3>
        <p v-for="name in list.removed" :key="`-${name}`" class="line"><del>{{ name }}</del></p>
        <p v-for="name in list.added" :key="`+${name}`" class="line"><ins>{{ name }}</ins></p>
      </div>
      <div v-if="pictures">
        <h3 class="label">Picture at the top</h3>
        <div class="pictures">
          <figure><figcaption>Before</figcaption><img v-if="pictures.before" :src="pictures.before" alt="" /><span v-else class="muted">No picture</span></figure>
          <figure><figcaption>Now</figcaption><img v-if="pictures.after" :src="pictures.after" alt="" /><span v-else class="muted">No picture</span></figure>
        </div>
      </div>
      <div v-if="isTextChanged">
        <div class="spread">
          <h3 class="label">Text</h3>
          <button v-if="hasGaps" type="button" class="text-button" @click="isComplete = !isComplete">{{ isComplete ? 'Only what changed' : 'Show all of the text' }}</button>
        </div>
        <template v-for="(line, i) in shown" :key="i">
          <p v-if="typeof line === 'number'" class="gap">{{ line === 1 ? '1 paragraph' : `${line} paragraphs` }} without changes</p>
          <p v-else class="line" :class="{ changed: !isSameLine(line) }"><component :is="p.type === 'same' ? 'span' : p.type === 'added' ? 'ins' : 'del'" v-for="(p, j) in line" :key="j">{{ p.text }}</component></p>
        </template>
      </div>
    </template>
  </section>
</template>

<style scoped>
h3 {
  font: 600 0.8rem Barlow, system-ui, sans-serif;
}

.line {
  max-width: 52rem;
  padding: 0.35rem 0.75rem;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
  border-left: 3px solid transparent;
}

.changed {
  background: rgb(255 255 255 / 3%);
  border-color: var(--teal);
}

ins,
del {
  padding: 0.05em 0.15em;
  border-radius: 0.25rem;
  box-decoration-break: clone;
}

ins {
  color: #d5f7c4;
  text-decoration: none;
  background: rgb(110 200 90 / 28%);
}

del {
  color: #ffc4ba;
  background: rgb(255 100 80 / 22%);
}

.gap {
  margin: 0.4rem 0;
  padding: 0.25rem 0.75rem;
  color: var(--muted);
  font-size: 0.9rem;
  border-block: 1px dashed var(--line);
}

.pictures {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(14rem, 100%), 1fr));
  gap: 1rem;
  max-width: 52rem;
}

figure {
  display: grid;
  gap: 0.3rem;
  align-content: start;
  margin: 0;
}

figcaption {
  color: var(--muted);
  font-size: 0.9rem;
}

img {
  width: 100%;
  border-radius: 0.4rem;
}
</style>

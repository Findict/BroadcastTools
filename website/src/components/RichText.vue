<script setup lang="ts">
import { computed, h, type VNodeChild } from 'vue'
import { parseText, type Part } from '../../shared/text'

/** A text that someone wrote, with its Markdown. Never shows it as HTML. */
const props = withDefaults(
  defineProps<{
    text: string
    /** For headings in it. */
    level?: 2 | 3 | 4
    /** Show pictures from other websites, instead of a link to them. Only for texts by people we trust. */
    hasPictures?: boolean
  }>(),
  { level: 2 },
)

const parts = computed(() => parseText(props.text))

const link = (url: string, content: VNodeChild[]) => h('a', { href: url, ...(new URL(url, location.origin).origin === location.origin ? {} : { target: '_blank', rel: 'noopener nofollow ugc' }) }, content)

function toNode(part: Part): VNodeChild {
  if (typeof part === 'string') return part
  const { tag, attributes, content } = part
  const inside = content.map(toNode)
  if (/^h\d$/.test(tag)) {
    // The title of the page is above it, so "#" and "##" are the same.
    return h(`h${Math.min(6, props.level + Math.max(0, Number(tag[1]) - 2))}`, inside)
  }
  if (tag === 'a') return link(String(attributes.href), inside)
  if (tag === 'img') return props.hasPictures ? h('img', { ...attributes, loading: 'lazy' }) : link(String(attributes.src), [attributes.alt || 'Picture'])
  if (tag === 'table') return h('div', { class: 'table' }, [h('table', inside)])
  return h(tag, attributes, inside)
}

const Content = () => parts.value.map(toNode)
</script>

<template>
  <div class="text"><Content /></div>
</template>

<style scoped>
.text {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.9rem;
  max-width: var(--text-width, 45rem);
  overflow-wrap: anywhere;
}

.text :deep(:is(h2, h3, h4, h5, h6)) {
  margin: 0.4rem 0 0;
}

.text :deep(:is(h4, h5, h6)) {
  font: italic 800 1.15rem/1.1 var(--heavy);
}

.text :deep(:is(ul, ol)) {
  display: grid;
  gap: 0.25rem;
  margin: 0;
  padding-left: 1.4rem;
}

.text :deep(li > :is(ul, ol, p + p)) {
  margin-top: 0.25rem;
}

.text :deep(blockquote) {
  display: grid;
  gap: 0.6rem;
  margin: 0;
  padding-left: 0.9rem;
  color: var(--muted);
  border-left: 3px solid var(--teal);
}

.text :deep(img) {
  display: block;
  max-height: 32rem;
  margin: 0 auto;
  border-radius: 0.4rem;
}

.text :deep(hr) {
  width: 100%;
  margin: 0.4rem 0;
  border: 0;
  border-top: 1px solid var(--line);
}

.text :deep(:is(code, pre)) {
  font-family: ui-monospace, Consolas, monospace;
  font-size: 0.9em;
  background: #0c1d24;
  border-radius: 0.3rem;
}

.text :deep(code) {
  padding: 0.1em 0.35em;
}

.text :deep(pre) {
  margin: 0;
  padding: 0.75rem 1rem;
  overflow-x: auto;
  overflow-wrap: normal;
}

/* A wide table scrolls by itself, so the page doesn't. */
.text :deep(.table) {
  overflow-x: auto;
  overflow-wrap: normal;
}

.text :deep(table) {
  border-collapse: collapse;
}

.text :deep(:is(th, td)) {
  padding: 0.4rem 0.75rem;
  text-align: left;
  border: 1px solid var(--line);
}

.text :deep(th) {
  background: var(--raised);
}
</style>

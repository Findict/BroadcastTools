<script setup lang="ts">
import { computed, h, type VNodeChild } from 'vue'
import { parseText, type Inline } from '../../shared/text'

/** A text that someone wrote, with its simple formatting. Never shows it as HTML. */
const props = withDefaults(defineProps<{ text: string; /** For headings in it. */ level?: 2 | 3 | 4 }>(), { level: 2 })

const blocks = computed(() => parseText(props.text))

const toNodes = (parts: Inline[]): VNodeChild[] =>
  parts.map((part) => {
    if (typeof part === 'string') return part
    if (part.type === 'link') return h('a', { href: part.url, ...(new URL(part.url).origin === location.origin ? {} : { target: '_blank', rel: 'noopener nofollow ugc' }) }, toNodes(part.content))
    return h(part.type === 'bold' ? 'strong' : 'em', toNodes(part.content))
  })
const withBreaks = (lines: Inline[][]) => lines.flatMap((line, i) => (i === 0 ? toNodes(line) : [h('br'), ...toNodes(line)]))

const Content = () =>
  blocks.value.map(({ type, lines }) => {
    if (type === 'heading') return h(`h${props.level}`, withBreaks(lines))
    if (type === 'paragraph') return h('p', withBreaks(lines))
    if (type === 'quote') return h('blockquote', withBreaks(lines))
    return h(type === 'list' ? 'ul' : 'ol', lines.map((line) => h('li', toNodes(line))))
  })
</script>

<template>
  <div class="text"><Content /></div>
</template>

<style scoped>
.text {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.9rem;
  max-width: 45rem;
  overflow-wrap: anywhere;
}

.text :deep(:is(h2, h3, h4)) {
  margin-top: 0.4rem;
}

.text :deep(:is(ul, ol)) {
  display: grid;
  gap: 0.25rem;
  margin: 0;
  padding-left: 1.4rem;
}

.text :deep(blockquote) {
  margin: 0;
  padding-left: 0.9rem;
  color: var(--muted);
  border-left: 3px solid var(--teal);
}
</style>

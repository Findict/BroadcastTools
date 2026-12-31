/*
 * The simple formatting in texts that people write on the site. It becomes a list of parts and never HTML, so whatever someone
 * types can't do anything on the page of a reader.
 *
 *   ## Heading          **bold**    *italic*
 *   - list              [text](https://example.com), or just the address
 *   1. numbered list    > quote
 */

export type Inline = string | { type: 'bold' | 'italic'; content: Inline[] } | { type: 'link'; url: string; content: Inline[] }

export interface Block {
  type: 'heading' | 'paragraph' | 'quote' | 'list' | 'numbers'
  lines: Inline[][]
}

// The numbers keep a text that was made to be slow from being slow.
const INLINE = /\*\*(?=\S)([^\n]{0,1000}?\S)\*\*|\*(?=[^\s*])([^\n*]{0,1000}?)(?<=\S)\*|\[([^\]\n]{1,300})\]\((https?:\/\/[^\s)]{1,2000})\)|(https?:\/\/[^\s<>"]{1,2000})/

function toUrl(text: string) {
  try {
    const url = new URL(text)
    return ['http:', 'https:'].includes(url.protocol) && url.username === '' ? url.href : null
  } catch {
    return null
  }
}

function parseInline(text: string): Inline[] {
  const parts: Inline[] = []
  let rest = text
  for (let match = INLINE.exec(rest); match; match = INLINE.exec(rest)) {
    if (match.index > 0) parts.push(rest.slice(0, match.index))
    let length = match[0].length
    if (match[1] !== undefined) {
      parts.push({ type: 'bold', content: parseInline(match[1]) })
    } else if (match[2] !== undefined) {
      parts.push({ type: 'italic', content: parseInline(match[2]) })
    } else {
      // The end of a sentence is not part of an address.
      const address = match[4] ?? match[5].replace(/[.,;:!?)'*]+$/, '')
      const url = toUrl(address)
      if (match[5] !== undefined) length = address.length
      parts.push(url ? { type: 'link', url, content: [match[3] ?? address] } : rest.slice(match.index, match.index + length))
    }
    rest = rest.slice(match.index + length)
  }
  if (rest !== '') parts.push(rest)
  return parts
}

const STARTS: [Block['type'], RegExp][] = [
  ['heading', /^#{1,4}\s+/],
  ['list', /^\s*[-*•]\s+/],
  ['numbers', /^\s*\d{1,3}[.)]\s+/],
  ['quote', /^>\s?/],
]

export function parseText(text: string): Block[] {
  const blocks: Block[] = []
  let isNew = true
  for (const line of text.replaceAll('\r', '').split('\n')) {
    if (line.trim() === '') {
      isNew = true
      continue
    }
    const [type, start] = STARTS.find(([, pattern]) => pattern.test(line)) ?? (['paragraph', /^/] as const)
    const content = parseInline(line.replace(start, '').trim())
    const last = blocks.at(-1)
    if (!isNew && last?.type === type && type !== 'heading') last.lines.push(content)
    else blocks.push({ type, lines: [content] })
    isNew = false
  }
  return blocks
}

const toPlain = (parts: Inline[]): string => parts.map((p) => (typeof p === 'string' ? p : toPlain(p.content))).join('')

/** The first words without formatting, such as for a list. Headings are left out, as they say little without the text below them. */
export function getIntro(text: string, maxLength = 200) {
  const blocks = parseText(text)
  const words = (blocks.some((b) => b.type !== 'heading') ? blocks.filter((b) => b.type !== 'heading') : blocks).flatMap((b) => b.lines.map(toPlain)).join(' ')
  if (words.length <= maxLength) return words
  const cut = words.slice(0, maxLength)
  return `${cut.slice(0, cut.lastIndexOf(' ') > maxLength / 2 ? cut.lastIndexOf(' ') : maxLength).replace(/[\s.,;:!?–-]+$/, '')}…`
}

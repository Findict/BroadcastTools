import MarkdownIt from 'markdown-it'

/*
 * The Markdown in texts that people write on the site. It becomes a tree of parts and never HTML, so whatever someone types
 * can't do anything on the page of a reader.
 */

export type Part = string | { tag: string; attributes: Record<string, string | number>; content: Part[] }

const markdown = new MarkdownIt({ html: false, linkify: true, breaks: true })
// A line that starts with spaces is no code, which is only confusing for people who don't write any. Between ``` still works.
markdown.disable('code')
// Only full addresses become a link by themselves, so not every name with a dot in it.
markdown.linkify.set({ fuzzyLink: false, fuzzyEmail: false, fuzzyIP: false })

/** Only other websites, and pages of this one such as "/races/8". */
markdown.validateLink = (address) => {
  if (/^\/(?![/\\])/.test(address)) return true
  try {
    const url = new URL(address)
    return ['http:', 'https:'].includes(url.protocol) && url.username === ''
  } catch {
    return false
  }
}

type Token = ReturnType<typeof markdown.parse>[number]

function toParts(tokens: Token[]): Part[] {
  const parts: Part[] = []
  /** Where the next part goes: the innermost one that is still open. */
  const open = [parts]
  for (const token of tokens) {
    const { type, tag, content, children, nesting } = token
    const add = (inside: Part[]) => {
      open.at(-1)!.push({ tag, attributes: Object.fromEntries(token.attrs ?? []), content: inside })
      return inside
    }
    // The paragraphs in a short list, which has no space between its lines.
    if (token.hidden) continue
    if (nesting === 1) open.push(add([]))
    else if (nesting === -1) open.pop()
    else if (type === 'inline') open.at(-1)!.push(...toParts(children ?? []))
    else if (type === 'softbreak' || type === 'hardbreak') open.at(-1)!.push({ tag: 'br', attributes: {}, content: [] })
    else if (type === 'fence') open.at(-1)!.push({ tag: 'pre', attributes: {}, content: [content] })
    else if (type === 'image') open.at(-1)!.push({ tag, attributes: { src: token.attrGet('src') ?? '', alt: content }, content: [] })
    else if (tag !== '') add(content === '' ? [] : [content])
    else if (content !== '') open.at(-1)!.push(content)
  }
  return parts
}

export const parseText = (text: string) => toParts(markdown.parse(text, {}))

const toPlain = (part: Part): string => (typeof part === 'string' ? part : ['br', 'li', 'p'].includes(part.tag) ? `${part.content.map(toPlain).join('')} ` : part.content.map(toPlain).join(''))

/** The first words without formatting, such as for a list. Headings are left out, as they say little without the text below them. */
export function getIntro(text: string, maxLength = 200) {
  // More than enough, whatever formatting is in it.
  const parts = parseText(text.slice(0, 3000))
  const isText = (part: Part) => typeof part === 'string' || !/^(h\d|hr|pre|table)$/.test(part.tag)
  const words = (parts.some(isText) ? parts.filter(isText) : parts).map(toPlain).join(' ').replace(/\s+/g, ' ').trim()
  if (words.length <= maxLength) return words
  const cut = words.slice(0, maxLength)
  return `${cut.slice(0, cut.lastIndexOf(' ') > maxLength / 2 ? cut.lastIndexOf(' ') : maxLength).replace(/[\s.,;:!?–-]+$/, '')}…`
}

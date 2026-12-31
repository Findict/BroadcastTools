import { describe, expect, it } from 'vitest'
import { getIntro, parseText, type Part } from '../shared/text'

/** Short to read and compare: "p(one, em(two))". */
const show = (parts: Part[]): string =>
  parts.map((p) => (typeof p === 'string' ? p : `${p.tag}${Object.entries(p.attributes).map(([k, v]) => `[${k}=${v}]`).join('')}${p.content.length > 0 ? `(${show(p.content)})` : ''}`)).join('|')
const parse = (text: string) => show(parseText(text))

describe('formatted text', () => {
  it('knows headings, paragraphs, lists and quotes', () => {
    expect(parse('## Title\nOne\r\ntwo\n\nThree')).toBe('h2(Title)|p(One|br|two)|p(Three)')
    expect(parse('- a\n- b\n  - c\n\n3. d\n4. e')).toBe('ul(li(a)|li(b|ul(li(c))))|ol[start=3](li(d)|li(e))')
    expect(parse('> a\n> - b')).toBe('blockquote(p(a)|ul(li(b)))')
    expect(parse('a\n\n---')).toBe('p(a)|hr')
  })

  it('knows tables, code and pictures', () => {
    expect(parse('| A | B |\n| - | -: |\n| 1 | **2** |')).toBe('table(thead(tr(th(A)|th[style=text-align:right](B)))|tbody(tr(td(1)|td[style=text-align:right](strong(2)))))')
    expect(parse('`a*b*`\n\n```js\n<b>\n```\n\n    no code')).toBe('p(code(a*b*))|pre(<b>\n)|p(no code)')
    expect(parse('![The *start*](https://a.test/x.jpg)')).toBe('p(img[src=https://a.test/x.jpg][alt=The *start*])')
  })

  it('knows bold, italic, struck and links', () => {
    expect(parse('a **b *c* d** _e_ ~~f~~')).toBe('p(a |strong(b |em(c)| d)| |em(e)| |s(f))')
    expect(parse('See [the video](https://youtu.be/x?a=1&b=2).')).toBe('p(See |a[href=https://youtu.be/x?a=1&b=2](the video)|.)')
    expect(parse('(https://a.test/b_c).')).toBe('p((|a[href=https://a.test/b_c](https://a.test/b_c)|).)')
    expect(parse('[race](/races/8)')).toBe('p(a[href=/races/8](race))')
  })

  it('leaves names and calculations alone', () => {
    for (const text of ['Michael_MH7 and E.Silver', '2 * 3 * 4', 'findict.net', 'a@b.test', '[x]', 'P1 **']) expect(parse(text), text).toBe(`p(${text})`)
  })

  it('only links to websites, and never makes HTML', () => {
    for (const text of ['[x](javascript:alert(1))', '[x](data:text/html,1)', '[x](//evil.test)', '![x](data:image/png;base64,AAAA)', '![x](javascript:1)', '[x](vbscript:1)', '<a href="javascript:1">x</a>', '<img src=x onerror=alert(1)>', '[x](https://user:pass@evil.test)']) {
      expect(parse(text).replace(/a\[href=https?:[^\]]*\]/g, ''), text).not.toMatch(/\[(href|src)=/)
    }
    // Stays on this site.
    expect(parse('[x](/\\evil.test)')).toBe('p(a[href=/%5Cevil.test](x))')
    expect(parse('<b>x</b>\n\n<script>1</script>')).toBe('p(<b>x</b>)|p(<script>1</script>)')
  })

  it('is quick, whatever someone types', () => {
    const start = performance.now()
    for (const part of ['[', '*', '**a', '* a', '[a](', 'https://', '*a ', '[a]', '> ', '- ', '`', '|', '![', '~~a', '<', '&#', '\n- a\n', '|a|\n|-|\n']) parseText(part.repeat(30_000 / part.length))
    expect(performance.now() - start).toBeLessThan(3000)
  })

  it('has a short start for lists of articles', () => {
    expect(getIntro('## Heading\n**Bold** start with [a link](https://a.test).\n\nMore')).toBe('Bold start with a link. More')
    expect(getIntro('## Only a heading')).toBe('Only a heading')
    expect(getIntro('')).toBe('')
    expect(getIntro('| A |\n| - |\n\n![Start](https://a.test/x.jpg)\n\n- One\n- Two\nthree')).toBe('One Two three')
    const long = getIntro('word '.repeat(100))
    expect(long).toMatch(/word…$/)
    expect(long.length).toBeLessThanOrEqual(201)
  })
})

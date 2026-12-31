import { describe, expect, it } from 'vitest'
import { getIntro, parseText } from '../shared/text'

const inline = (text: string) => parseText(text)[0].lines[0]

describe('formatted text', () => {
  it('knows headings, lists, quotes and paragraphs', () => {
    expect(parseText('## Title\nOne\r\ntwo\n\nThree\n- a\n- b\n1. c\n2) d\n> e').map((b) => [b.type, b.lines])).toEqual([
      ['heading', [['Title']]],
      ['paragraph', [['One'], ['two']]],
      ['paragraph', [['Three']]],
      ['list', [['a'], ['b']]],
      ['numbers', [['c'], ['d']]],
      ['quote', [['e']]],
    ])
  })

  it('knows bold, italic and links', () => {
    expect(inline('a **b *c* d** *e*')).toEqual(['a ', { type: 'bold', content: ['b ', { type: 'italic', content: ['c'] }, ' d'] }, ' ', { type: 'italic', content: ['e'] }])
    expect(inline('See [the video](https://youtu.be/x?a=1&b=2).')).toEqual(['See ', { type: 'link', url: 'https://youtu.be/x?a=1&b=2', content: ['the video'] }, '.'])
    expect(inline('(https://a.test/b_c).')).toEqual(['(', { type: 'link', url: 'https://a.test/b_c', content: ['https://a.test/b_c'] }, ').'])
  })

  it('leaves names and calculations alone', () => {
    for (const text of ['Michael_MH7 and __x__', '2 * 3 * 4', '* ', '**', '****', '[x]', '[x](y)', 'P1 **']) expect(parseText(text).flatMap((b) => b.lines.flat()).every((p) => typeof p === 'string'), text).toBe(true)
  })

  it('only links to websites, and never makes HTML', () => {
    for (const text of ['[x](javascript:alert(1))', '[x](data:text/html,1)', '[x](//evil.test)', '<a href="javascript:1">x</a>', '<img src=x onerror=alert(1)>', '[x](https://user:pass@evil.test)']) {
      expect(JSON.stringify(parseText(text)), text).not.toContain('"link"')
    }
    expect(inline('<b>x</b>')).toEqual(['<b>x</b>'])
  })

  it('is quick, whatever someone types', () => {
    const start = performance.now()
    for (const part of ['[', '*', '**a', '* a', '[a](', 'https://', '*a ', '[a]']) parseText(part.repeat(30_000 / part.length))
    expect(performance.now() - start).toBeLessThan(3000)
  })

  it('has a short start for lists of articles', () => {
    expect(getIntro('## Heading\n**Bold** start with [a link](https://a.test).\n\nMore')).toBe('Bold start with a link. More')
    expect(getIntro('## Only a heading')).toBe('Only a heading')
    expect(getIntro('')).toBe('')
    const long = getIntro('word '.repeat(100))
    expect(long).toMatch(/word…$/)
    expect(long.length).toBeLessThanOrEqual(201)
  })
})

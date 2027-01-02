import { describe, expect, it } from 'vitest'
import { diffText, diffWords, isSameLine, type DiffLine } from '../shared/diff'

/** As "same [-removed-] {+added+}". */
const show = (line: DiffLine) => line.map(({ type, text }) => (type === 'same' ? text : type === 'removed' ? `[-${text}-]` : `{+${text}+}`)).join('')
const words = (a: string, b: string) => show(diffWords(a, b))
const side = (lines: DiffLine[], other: 'added' | 'removed') => lines.map((l) => l.filter((p) => p.type !== other).map((p) => p.text).join('')).filter(Boolean)

describe('the differences between two versions', () => {
  it('are shown by word', () => {
    expect(words('He won the race', 'He won the race')).toBe('He won the race')
    expect(words('He won the race.', 'He lost the race.')).toBe('He [-won-]{+lost+} the race.')
    expect(words('He won the race', 'He won the very last race')).toBe('He won the {+very last +}race')
    expect(words('He won the whole race', 'He won the race')).toBe('He won the [-whole -]race')
    expect(words('A great race, with Gérald in front', 'A great race! With Gérald in front')).toBe('A great race[-, with-]{+! With+} Gérald in front')
    expect(words('', 'New')).toBe('{+New+}')
  })

  it('show words next to each other as one change', () => {
    expect(words('What a red car was that on the track', 'What a blue bike was that on the track')).toBe('What a [-red car-]{+blue bike+} was that on the track')
  })

  it('show another line as a whole when little stayed the same', () => {
    expect(words('The start was chaos', 'Nobody saw the end')).toBe('[-The start was chaos-]{+Nobody saw the end+}')
  })

  it('are only in the lines that changed', () => {
    const lines = diffText('# Title\n\nFirst part.\n\nSecond part here.\n\nLast.', '# Title\n\nFirst part.\n\nSecond part there.\n\nAnother one.\n\nLast.')
    expect(lines.map(show)).toEqual(['# Title', 'First part.', 'Second part [-here-]{+there+}.', '{+Another one.+}', 'Last.'])
    expect(diffText('One\nTwo is long enough\nThree', 'One\nTwo was long enough\nThree').map(show)).toEqual(['One', 'Two [-is-]{+was+} long enough', 'Three'])
    expect(diffText('Same\n\ntext', 'Same\ntext').every(isSameLine)).toBe(true)
    expect(diffText('', 'Hello').map(show)).toEqual(['{+Hello+}'])
  })

  it('always add up to both versions, whatever was changed', () => {
    let seed = 7
    const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n
    for (let i = 0; i < 300; i++) {
      const make = () => Array.from({ length: random(9) }, () => Array.from({ length: 1 + random(7) }, () => 'abcd'[random(4)]).join(' ')).join('\n')
      const [a, b] = [make(), make()]
      const lines = diffText(a, b)
      // Lines can be split into an older and a newer one, so only the words and their order count.
      const flat = (x: string[]) => x.join(' ').replace(/\s+/g, ' ').trim()
      expect([flat(side(lines, 'added')), flat(side(lines, 'removed'))]).toEqual([flat([a]), flat([b])])
    }
  })

  it('are found quickly in the longest texts, also when everything is different', () => {
    const long = (word: string) => Array.from({ length: 15_000 }, (_, i) => `${word}${(i * 7919) % 97}`).join(' ').slice(0, 30_000)
    const start = performance.now()
    diffText(long('a'), long('b'))
    diffText(long('a').replaceAll(' ', '\n'), long('a').replaceAll(' ', '\n').replaceAll('a5', 'x'))
    expect(performance.now() - start).toBeLessThan(2000)
  })
})

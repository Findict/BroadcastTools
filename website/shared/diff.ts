/** A piece of a text, and which of the two versions it is in. */
export interface Piece {
  type: 'same' | 'added' | 'removed'
  text: string
}

/** One line of a text. Without anything added or removed it is the same in both. */
export type DiffLine = Piece[]

/** With more differences than this there is no point in looking for what stayed the same, and it would take too long. */
const MAX_DIFFERENCES = 1500

/** The most pairs of changed lines to look at, which is more than anyone edits at once. */
const MAX_PAIRS = 400

/** Below this part of a line that stayed the same, it is easier to read as another line. */
const MIN_SAME = 0.35

type Step<T> = { type: Piece['type']; item: T }

/** The shortest way to get from one list to the other. See "An O(ND) Difference Algorithm and Its Variations" by Myers. */
function compare<T>(a: T[], b: T[]): Step<T>[] {
  let start = 0
  while (start < a.length && start < b.length && a[start] === b[start]) start++
  let end = 0
  while (end < a.length - start && end < b.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++

  const same = (items: T[]) => items.map((item): Step<T> => ({ type: 'same', item }))
  return [...same(a.slice(0, start)), ...compareMiddle(a.slice(start, a.length - end), b.slice(start, b.length - end)), ...same(a.slice(a.length - end))]
}

function compareMiddle<T>(a: T[], b: T[]): Step<T>[] {
  const everything: Step<T>[] = [...a.map((item): Step<T> => ({ type: 'removed', item })), ...b.map((item): Step<T> => ({ type: 'added', item }))]
  if (a.length === 0 || b.length === 0) return everything

  const max = Math.min(a.length + b.length, MAX_DIFFERENCES)
  /** How far it got in the first list, on each diagonal. */
  const reach = new Int32Array(2 * max + 3)
  const middle = max + 1
  const history: Int32Array[] = []
  const goesDown = (reached: Int32Array, offset: number, k: number, d: number) => k === -d || (k !== d && reached[offset + k - 1] < reached[offset + k + 1])

  for (let d = 0; d <= max; d++) {
    // Only the part that this round can use.
    history.push(reach.slice(middle - d - 1, middle + d + 2))
    for (let k = -d; k <= d; k += 2) {
      let x = goesDown(reach, middle, k, d) ? reach[middle + k + 1] : reach[middle + k - 1] + 1
      while (x < a.length && x - k < b.length && a[x] === b[x - k]) x++
      reach[middle + k] = x
      if (x >= a.length && x - k >= b.length) return trace(d)
    }
  }
  return everything

  /** Goes all the way back. */
  function trace(last: number) {
    const steps: Step<T>[] = []
    let x = a.length
    let y = b.length
    for (let d = last; d >= 0; d--) {
      const before = history[d]
      const k = x - y
      const isDown = goesDown(before, d + 1, k, d)
      const previousK = isDown ? k + 1 : k - 1
      const previousX = d === 0 ? 0 : before[d + 1 + previousK]
      const previousY = d === 0 ? 0 : previousX - previousK
      while (x > previousX && y > previousY) {
        steps.push({ type: 'same', item: a[--x] })
        y--
      }
      if (d > 0) steps.push(isDown ? { type: 'added', item: b[--y] } : { type: 'removed', item: a[--x] })
    }
    return steps.reverse()
  }
}

/** Puts what belongs together in one piece. What was removed always comes before what took its place. */
function join(steps: Step<string>[]): Piece[] {
  const pieces: Piece[] = []
  let removed = ''
  let added = ''
  let space = ''
  const flush = () => {
    if (removed) pieces.push({ type: 'removed', text: removed })
    if (added) pieces.push({ type: 'added', text: added })
    removed = added = ''
  }
  const addSame = (text: string) => {
    const last = pieces.at(-1)
    if (last?.type === 'same') last.text += text
    else if (text) pieces.push({ type: 'same', text })
  }
  for (const { type, item } of steps) {
    if (type === 'same') {
      // A space between two changed words is part of the change, which is easier to read.
      if ((removed || added) && !space && /^\s+$/.test(item)) space = item
      else {
        flush()
        addSame(space + item)
        space = ''
      }
      continue
    }
    removed += removed || added ? space : ''
    added += space
    space = ''
    if (type === 'removed') removed += item
    else added += item
  }
  flush()
  addSame(space)
  return pieces
}

const toWords = (text: string) => text.match(/[\p{L}\p{N}]+|\s+|[^\p{L}\p{N}\s]/gu) ?? []

/** The differences between two lines, by word. */
export function diffWords(older: string, newer: string): Piece[] {
  const pieces = join(compare(toWords(older), toWords(newer)))
  const same = pieces.reduce((n, p) => n + (p.type === 'same' ? p.text.trim().length : 0), 0)
  if (same >= MIN_SAME * Math.max(older.trim().length, newer.trim().length)) return pieces
  return [older && ({ type: 'removed', text: older } as const), newer && ({ type: 'added', text: newer } as const)].filter((p) => p !== '')
}

/** The differences between two texts. Lines that look like each other are compared by word. */
export function diffText(older: string, newer: string): DiffLine[] {
  const lines: DiffLine[] = []
  let removed: string[] = []
  let added: string[] = []
  const flush = () => {
    // An empty line says nothing about which lines belong together.
    const [before, after] = [removed.filter((l) => l.trim()), added.filter((l) => l.trim())]
    const isShort = before.length * after.length <= MAX_PAIRS
    let next = 0
    for (const line of before) {
      // The first one that looks like it. What is before that one is new.
      const found = isShort ? after.findIndex((other, i) => i >= next && diffWords(line, other).some((p) => p.type === 'same')) : -1
      if (found === -1) lines.push([{ type: 'removed', text: line }])
      else {
        after.slice(next, found).forEach((text) => lines.push([{ type: 'added', text }]))
        lines.push(diffWords(line, after[found]))
        next = found + 1
      }
    }
    after.slice(next).forEach((text) => lines.push([{ type: 'added', text }]))
    removed = []
    added = []
  }
  for (const { type, item } of compare(older.split(/\r?\n/), newer.split(/\r?\n/))) {
    if (type === 'removed') removed.push(item)
    else if (type === 'added') added.push(item)
    else {
      flush()
      if (item.trim()) lines.push([{ type: 'same', text: item }])
    }
  }
  flush()
  return lines
}

export const isSameLine = (line: DiffLine) => line.every((piece) => piece.type === 'same')

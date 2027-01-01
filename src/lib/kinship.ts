import type { Person, TreeData } from './model'
import { ancestorsOf, byNearest, childLinks, childWord, kinName, kinOfSpouse, lineChildrenOf, otherParent, parentLinks, parentWord, relationOf, spouseOfKin, spousesOf } from './tree'

// The path between two people, for the “How are we related?” page. What they are
// called comes from `relationOf` in tree.ts; this finds the people in between.

/** One way two people share ancestry */
export interface BloodLine {
  /** What the second person is to the first along this line */
  name: string
  /** What the first person is to the second along it */
  back: string
  /** The couple, or the one person, both descend from. On a direct line it is the older of the two. */
  shared: Person[]
  /** From just below the shared ancestors down to each person, who comes last. Empty for the one who is the ancestor. */
  left: Person[]
  right: Person[]
  /** Set when the line runs through one parent only and the other is known to differ: half-brothers, half-cousins */
  half: boolean
}

export interface ChainStep {
  person: Person
  /** What this person is to the one before: "Mother", "Son", "Spouse". Unset for the first. */
  word?: string
}

/** One way two people are connected. It is drawn as a chain when it has one, otherwise as the two sides of its line. */
export interface Way {
  /** What the second person is to the first. Unset when they are joined only by a longer chain of families. */
  name?: string
  /** What the first person is to the second the same way, which the nearest name the other way round need not be */
  back?: string
  /** The ancestry they share. Unset when they share none. */
  line?: BloodLine
  /** Person by person from the first to the second: a direct line, or people who share no ancestry */
  chain?: ChainStep[]
}

/** The people from `top` down to the one whose ancestors these are, each a generation nearer */
function descent(t: TreeData, top: number, generations: Map<number, number>): Person[] {
  const out = [t.people[top]]
  for (let g = generations.get(top)!; g > 0; g--) {
    const next = lineChildrenOf(t, out.at(-1)!.id).find((c) => generations.get(c.id) === g - 1)
    if (!next) return []
    out.push(next)
  }
  return out
}

/**
 * Every way two people share ancestry, nearest first. Two lines are different when they
 * part at different children, so a couple is one line, and cousins on both sides have two.
 */
export function bloodLines(t: TreeData, a: number, b: number): BloodLine[] {
  const target = t.people[b]
  if (!target || !t.people[a] || a === b) return []
  const side = (id: number) => {
    const generations = new Map([[id, 0], ...ancestorsOf(t, id)])
    // One child of a shared ancestor can begin many lines
    const known = new Map<number, Person[]>()
    const down = (from?: Person) => {
      if (!from) return []
      if (!known.has(from.id)) known.set(from.id, descent(t, from.id, generations))
      return known.get(from.id)!
    }
    return { generations, down }
  }
  const ofA = side(a)
  const ofB = side(b)
  /** By the children a line parts at; undefined for a pair that makes no line */
  const found = new Map<string, Omit<BloodLine, 'half'> | undefined>()
  const add = (top: Person, c1?: Person, c2?: Person) => {
    const key = `${c1?.id}|${c2?.id}`
    if (found.has(key)) {
      found.get(key)?.shared.push(top)
      return
    }
    const left = ofA.down(c1)
    const right = ofB.down(c2)
    // A line that passes someone twice turns back on itself below the ancestor, and is no line of its own
    const ids = [top, ...left, ...right].map((p) => p.id)
    const sound = (!c1 || left.length) && (!c2 || right.length) && new Set(ids).size === ids.length
    found.set(key, sound ? { name: kinName(target, left.length, right.length), back: kinName(t.people[a], right.length, left.length), shared: [top], left, right } : undefined)
  }
  for (const id of ofA.generations.keys()) {
    if (!ofB.generations.has(id)) continue
    const children = lineChildrenOf(t, id)
    const towardsA = id === a ? [undefined] : children.filter((c) => ofA.generations.has(c.id))
    const towardsB = id === b ? [undefined] : children.filter((c) => ofB.generations.has(c.id))
    for (const c1 of towardsA) for (const c2 of towardsB) if (c1 !== c2) add(t.people[id], c1, c2)
  }
  const lines = [...found.values()]
    .flatMap((l) => (l ? [{ ...l, half: isHalf(t, l) }] : []))
    .sort((x, y) => byNearest({ ga: x.left.length, gb: x.right.length }, { ga: y.left.length, gb: y.right.length }))
  // Two people who both descend from both children (a sister and brother whose parents were cousins) have each line
  // twice, with the sides changed over: one way of being related, not two
  const seen = new Set<string>()
  return lines.filter(({ name, left, right }) => {
    const [x, y] = [left[0]?.id, right[0]?.id]
    seen.add(`${name}|${x}|${y}`)
    return !seen.has(`${name}|${y}|${x}`)
  })
}

function isHalf(t: TreeData, { shared, left, right }: Omit<BloodLine, 'half'>) {
  if (shared.length > 1 || !left.length || !right.length) return false
  const [x, y] = [left[0], right[0]].map((child) => otherParent(t, child.id, shared[0].id))
  return !!x && !!y && x.id !== y.id
}

/** Everyone one step away: parents and children by any tie, then spouses */
function neighbours(t: TreeData, id: number): ChainStep[] {
  return [
    ...parentLinks(t, id).map((l) => ({ person: l.parent, word: parentWord(l) })),
    ...childLinks(t, id).map((l) => ({ person: l.child, word: childWord(l) })),
    ...spousesOf(t, id).flatMap(({ spouse }) => (spouse ? [{ person: spouse, word: 'Spouse' }] : [])),
  ]
}

/** The shortest way from one person to another through any family tie */
function shortestPath(t: TreeData, a: number, b: number): Person[] {
  const cameFrom = new Map<number, number | undefined>([[a, undefined]])
  // A Map is read in the order it is filled, and keeps going as more is added, so it is also the queue
  for (const id of cameFrom.keys()) {
    if (id === b) break
    for (const { person } of neighbours(t, id)) if (!cameFrom.has(person.id)) cameFrom.set(person.id, id)
  }
  if (!cameFrom.has(b)) return []
  const out: Person[] = []
  for (let id: number | undefined = b; id !== undefined; id = cameFrom.get(id)) out.unshift(t.people[id])
  return out
}

/** Name each person by what they are to the one before */
function asChain(t: TreeData, people: Person[]): ChainStep[] {
  return people.map((person, i) => ({ person, word: i ? neighbours(t, people[i - 1].id).find((n) => n.person.id === person.id)?.word : undefined }))
}

/** A line read from the first person up to a shared ancestor and down to the second */
const along = ({ left, right, shared }: BloodLine) => [...left.toReversed(), shared[0], ...right]

/** The people of a direct line from the descendant up to the ancestor; undefined when the line has two sides */
export function directPath(line: BloodLine): Person[] | undefined {
  if (line.left.length && line.right.length) return undefined
  return line.left.length ? along(line) : along(line).toReversed()
}

/** Every way found in which two people are connected, nearest first. Empty when nothing in the tree joins them. */
export function connect(t: TreeData, a: number, b: number): Way[] {
  const rel = relationOf(t, a, b)
  const lines = rel?.kin ? bloodLines(t, ...rel.kin) : []
  if (!lines.length) {
    const path = shortestPath(t, a, b)
    return path.length ? [{ name: rel?.name, back: relationOf(t, b, a)?.name, chain: asChain(t, path) }] : []
  }
  const [from, to] = rel!.kin!
  if (from === a && to === b) return lines.map((line) => ({ name: line.name, back: line.back, line, chain: line.left.length && line.right.length ? undefined : asChain(t, along(line)) }))
  // By marriage: the blood line of the one they married, with the other person at the end it is missing. What the first is to
  // the second is said along the same marriage: brothers who married sisters are joined by two, and `relationOf` may pick the other
  const [line] = lines
  return from === a
    ? [{ name: rel!.name, back: kinOfSpouse(line.back), chain: asChain(t, [...along(line), t.people[b]]) }]
    : [{ name: rel!.name, back: spouseOfKin(line.back), chain: asChain(t, [t.people[a], ...along(line)]) }]
}

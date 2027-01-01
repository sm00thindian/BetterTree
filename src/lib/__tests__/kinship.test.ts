import { describe, expect, it } from 'vitest'
import { bloodLines, connect, type ChainStep } from '../kinship'
import { relationship } from '../tree'
import { buildSampleTree } from '../../data/sampleTree'
import { TreeBuilder } from './fixtures'
import type { Person } from '../model'

const ids = (people: Person[]) => people.map((p) => p.id)
const words = (chain?: ChainStep[]) => chain?.map((s) => (s.word ? `${s.word} ${s.person.id}` : `${s.person.id}`))

const people = (...sexes: string[]) => {
  const b = new TreeBuilder()
  sexes.forEach((s, i) => b.person(i + 1, `P${i + 1}`, 'Stone', s as Person['sex']))
  return b
}

// 1 + 2 → 3, 4 ; 3 + 5 → 6 ; 4 + 7 → 8 ; 6 → 9 ; 9 + 10
function family() {
  const b = people('M', 'F', 'M', 'F', 'F', 'M', 'M', 'F', 'F', 'M', 'M')
  b.family(1, 2, [3, 4])
  b.family(3, 5, [6])
  b.family(7, 4, [8])
  b.family(6, undefined, [9])
  b.family(10, 9, [])
  return b.t
}

describe('bloodLines', () => {
  it('runs both lines down from the couple two cousins share', () => {
    const [line, ...rest] = bloodLines(family(), 9, 8)
    expect(rest).toEqual([])
    expect(line).toMatchObject({ name: '1st cousin once removed', half: false })
    expect(ids(line.shared)).toEqual([1, 2])
    expect(ids(line.left)).toEqual([3, 6, 9])
    expect(ids(line.right)).toEqual([4, 8])
  })

  it('has one empty side on a direct line', () => {
    const [up] = bloodLines(family(), 9, 1)
    expect(up.name).toBe('Great-grandfather')
    expect([ids(up.left), up.right]).toEqual([[3, 6, 9], []])
    const [down] = bloodLines(family(), 1, 9)
    expect([down.left, ids(down.right)]).toEqual([[], [3, 6, 9]])
    expect(words(connect(family(), 1, 9)[0].chain)).toEqual(['1', 'Son 3', 'Son 6', 'Daughter 9'])
  })

  it('finds both lines of cousins whose parents were two sisters and two brothers', () => {
    const b = people('M', 'F', 'M', 'F', 'M', 'M', 'F', 'F', 'M', 'F')
    b.family(1, 2, [5, 6])
    b.family(3, 4, [7, 8])
    b.family(5, 7, [9])
    b.family(6, 8, [10])
    const lines = bloodLines(b.t, 9, 10)
    expect(lines.map((l) => [l.name, ids(l.shared)])).toEqual([['1st cousin', [1, 2]], ['1st cousin', [3, 4]]])
  })

  it('says when only one parent is shared, and only when the tree knows the other two', () => {
    const b = people('M', 'F', 'F', 'M', 'F', 'F')
    b.family(1, 2, [4])
    b.family(1, 3, [5])
    b.family(1, undefined, [6])
    expect(bloodLines(b.t, 4, 5)[0]).toMatchObject({ name: 'Sister', half: true })
    expect(bloodLines(b.t, 4, 6)[0].half).toBe(false)
  })

  it('does not call two children adopted by one person half-siblings for having other birth parents', () => {
    const b = people('M', 'F', 'M', 'F', 'F', 'M', 'F')
    b.family(1, 2, [6])
    b.family(3, 4, [7])
    const home = b.family(undefined, 5, [6, 7])
    b.t.families[home].ties = { 6: { mother: 'adopted' }, 7: { mother: 'adopted' } }
    expect(bloodLines(b.t, 6, 7)).toMatchObject([{ name: 'Sister', half: false, shared: [{ id: 5 }] }])
  })

  it('lists a line once when both people descend from both sides of it', () => {
    // 9 and 10 are a brother and sister whose parents, 7 and 8, were first cousins
    const b = people('M', 'F', 'M', 'F', 'F', 'M', 'M', 'F', 'M', 'F')
    b.family(1, 2, [3, 4])
    b.family(3, 5, [7])
    b.family(6, 4, [8])
    b.family(7, 8, [9, 10])
    expect(bloodLines(b.t, 9, 10).map((l) => [l.name, ids(l.shared)])).toEqual([['Sister', [7, 8]], ['2nd cousin', [1, 2]]])
  })

  it('does not double back through someone on the line', () => {
    // An uncle and his niece share his parents once; her own grandparents' parents add no second line
    const b = people('M', 'M', 'M', 'M', 'F')
    b.family(1, undefined, [2])
    b.family(2, undefined, [3, 4])
    b.family(4, undefined, [5])
    expect(bloodLines(b.t, 5, 3).map((l) => ids(l.shared))).toEqual([[2]])
  })
})

describe('connect', () => {
  it('follows a marriage from either end', () => {
    const t = family()
    const [a] = connect(t, 6, 7)
    expect([a.name, words(a.chain)]).toEqual(['Spouse of aunt', ['6', 'Father 3', 'Father 1', 'Daughter 4', 'Spouse 7']])
    const [b] = connect(t, 10, 6)
    expect([b.name, words(b.chain)]).toEqual(['Spouse’s father', ['10', 'Spouse 9', 'Father 6']])
  })

  it('says what each is to the other along the same line', () => {
    // Brothers 5 and 6 married sisters 7 and 8, so there are two marriages to go by
    const b = people('M', 'F', 'M', 'F', 'M', 'M', 'F', 'F')
    b.family(1, 2, [5, 6])
    b.family(3, 4, [7, 8])
    b.family(5, 7, [])
    b.family(6, 8, [])
    expect(connect(b.t, 5, 8)[0]).toMatchObject({ name: 'Spouse of brother', back: 'Spouse’s brother' })
    // 3 is a half-brother of 11’s grandfather, and his mother and 11’s were sisters: two lines of the same length
    const c = people('M', 'F', 'M', 'F', 'M', 'M', 'F', 'F', 'M', 'F', 'M')
    c.family(1, 2, [3])
    c.family(1, 4, [5])
    c.family(6, 7, [2, 10])
    c.family(5, 8, [9])
    c.family(9, 10, [11])
    expect(connect(c.t, 3, 11)).toMatchObject([{ name: 'Grand-nephew', back: 'Grand-uncle' }, { name: '1st cousin', back: '1st cousin' }])
    expect(connect(c.t, 11, 3)[0]).toMatchObject({ name: '1st cousin', back: '1st cousin' })
  })

  it('joins people no name covers by the shortest way, and says when nothing does', () => {
    const t = family()
    const [far] = connect(t, 10, 7)
    expect(far.name).toBeUndefined()
    expect(words(far.chain)).toEqual(['10', 'Spouse 9', 'Father 6', 'Father 3', 'Father 1', 'Daughter 4', 'Spouse 7'])
    expect(connect(t, 1, 11)).toEqual([])
  })

  it('leads with the line its name describes, for every pair in the sample family', () => {
    const t = buildSampleTree()
    const all = Object.keys(t.people).map(Number)
    for (const a of all.filter((_, i) => i % 9 === 0))
      for (const b of all) {
        if (a === b) continue
        const [way] = connect(t, a, b)
        expect(way?.name).toBe(relationship(t, a, b))
        if (!way) continue
        const ends = way.chain ? [way.chain[0].person, way.chain.at(-1)!.person] : [way.line!.left.at(-1)!, way.line!.right.at(-1)!]
        expect(ids(ends)).toEqual([a, b])
        expect(way.chain?.slice(1).every((s) => s.word) ?? true).toBe(true)
      }
  })
})

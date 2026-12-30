import { describe, expect, it } from 'vitest'
import { TreeBuilder, yearDate } from './fixtures'
import { ancestorsOf, birthChildrenOf, childLinks, childWord, descendantsOf, keptIn, lineChildrenOf, lineParents, parentGroups, parentLinks, parentWord, relationship, searchPeople } from '../tree'
import { heritageBreakdown } from '../stats'
import { SAMPLE_TREE_ID } from '../storage'

describe('keptIn', () => {
  it('names the program a tree came from when it is a known one', () => {
    expect(keptIn({})).toBe('RootsMagic')
    expect(keptIn({ program: 'Ancestry.com Member Trees' })).toBe('Ancestry')
    expect(keptIn({ program: 'FAMILY TREE MAKER for Windows' })).toBe('Family Tree Maker')
    expect(keptIn({ program: 'RootsMagic' })).toBe('RootsMagic')
  })

  it('names none for any other, or for the sample family', () => {
    for (const program of ['GEDCOM', 'Example Tree Maker', 'Genius Trees', 'My Ancestry Notes']) expect(keptIn({ program })).toBe('your family tree program')
    expect(keptIn({ id: SAMPLE_TREE_ID })).toBe('your family tree program')
  })
})

// 1 Adam + 2 Beth → 3 Carl, 4 Dora
// 3 Carl + 5 Erin → 6 Finn ; 4 Dora + 7 Gus → 8 Hana
// 6 Finn → 9 Ivy ; 8 Hana → 10 Jack
function sample() {
  const b = new TreeBuilder()
  b.person(1, 'Adam', 'Stone', 'M', yearDate(1850)).person(2, 'Beth', 'Reed', 'F', yearDate(1852))
  b.person(3, 'Carl', 'Stone', 'M', yearDate(1875)).person(4, 'Dora', 'Stone', 'F', yearDate(1878))
  b.person(5, 'Erin', 'Lake', 'F').person(6, 'Finn', 'Stone', 'M', yearDate(1900))
  b.person(7, 'Gus', 'Hill', 'M').person(8, 'Hana', 'Hill', 'F', yearDate(1903))
  b.person(9, 'Ivy', 'Stone', 'F', yearDate(1930)).person(10, 'Jack', 'Hill', 'M', yearDate(1931))
  b.family(1, 2, [3, 4])
  b.family(3, 5, [6])
  b.family(7, 4, [8])
  b.family(6, undefined, [9])
  b.family(undefined, 8, [10])
  return b.t
}

describe('relationships', () => {
  const t = sample()
  it('names direct lines', () => {
    expect(relationship(t, 9, 6)).toBe('Father')
    expect(relationship(t, 9, 3)).toBe('Grandfather')
    expect(relationship(t, 9, 2)).toBe('Great-grandmother')
    expect(relationship(t, 1, 9)).toBe('Great-granddaughter')
  })
  it('names collateral lines', () => {
    expect(relationship(t, 3, 4)).toBe('Sister')
    expect(relationship(t, 6, 4)).toBe('Aunt')
    expect(relationship(t, 4, 6)).toBe('Nephew')
    expect(relationship(t, 6, 8)).toBe('1st cousin')
    expect(relationship(t, 9, 8)).toBe('1st cousin once removed')
    expect(relationship(t, 9, 10)).toBe('2nd cousin')
    expect(relationship(t, 9, 4)).toBe('Grand-aunt')
  })
  it('names spouses and in-laws', () => {
    expect(relationship(t, 3, 5)).toBe('Spouse')
    expect(relationship(t, 9, 5)).toBe('Grandmother')
    expect(relationship(t, 6, 7)).toBe('Spouse of aunt')
    expect(relationship(t, 5, 4)).toBe('Spouse’s sister')
  })
  it('collects ancestors with generation numbers', () => {
    expect([...ancestorsOf(t, 9).entries()]).toEqual([[6, 1], [3, 2], [5, 2], [1, 3], [2, 3]])
  })
  it('searches by name and year', () => {
    expect(searchPeople(t, 'stone 1878').map((p) => p.id)).toEqual([4])
    // Someone left out does not take a place in a short list
    const [first, second] = searchPeople(t, 'stone')
    expect(searchPeople(t, 'stone', 1, (p) => p.id === first.id)).toEqual([second])
  })
})

// 1 Abel + 2 Bea → 3 Cy by birth. Bea's second husband 4 Dov (son of 9 Ira) is Cy's stepfather.
// 5 Eli + 6 Flo adopted 7 Gem, whose birth mother is 8 Hope, and 10 Jay, whose birth parents are not in the tree.
// 11 Kit is 8 Hope's by birth and was adopted by her husband 12 Lev.
function household() {
  const b = new TreeBuilder()
  b.person(1, 'Abel', 'Marsh', 'M', yearDate(1850)).person(2, 'Bea', 'Marsh', 'F', yearDate(1855))
  b.person(3, 'Cy', 'Marsh', 'M', yearDate(1876)).person(4, 'Dov', 'Pike', 'M', yearDate(1870)).person(9, 'Ira', 'Pike', 'M')
  b.person(5, 'Eli', 'Rowe', 'M').person(6, 'Flo', 'Rowe', 'F').person(7, 'Gem', 'Rowe', 'F').person(8, 'Hope', 'Vale', 'F')
  b.person(10, 'Jay', 'Rowe', 'M').person(11, 'Kit', 'Vale', 'F').person(12, 'Lev', 'Vale', 'M')
  // The stepfather's family comes first, as it can in a real file
  b.t.families[b.family(4, 2, [3])].ties = { 3: { father: 'step' } }
  b.family(1, 2, [3])
  b.family(9, undefined, [4])
  b.t.families[b.family(5, 6, [7, 10])].ties = { 7: { father: 'adopted', mother: 'adopted' }, 10: { father: 'adopted', mother: 'adopted' } }
  b.family(undefined, 8, [7])
  b.t.families[b.family(12, 8, [11])].ties = { 11: { father: 'adopted' } }
  return b.t
}

describe('parents who are not parents by birth', () => {
  const t = household()
  it('lists each parent once with how the child is tied to them', () => {
    expect(parentLinks(t, 3).map((l) => [l.parent.id, l.tie])).toEqual([[4, 'step'], [2, undefined], [1, undefined]])
  })
  it('runs ancestry through the birth parents, and through adoptive ones where there are no others', () => {
    expect(lineParents(t, 3)).toMatchObject({ father: { id: 1 }, mother: { id: 2 } })
    expect(lineParents(t, 4)).toMatchObject({ father: { id: 9 }, mother: undefined })
    expect(lineParents(t, 10)).toMatchObject({ father: { id: 5 }, mother: { id: 6 } })
  })
  it('never pairs a birth parent with an adoptive parent from another family', () => {
    // Gem's birth mother is known, so her line is Hope's alone, not Hope and the man who adopted her
    expect(lineParents(t, 7)).toEqual({ father: undefined, mother: t.people[8] })
    // Kit's mother's husband adopted her: one couple, so both
    expect(lineParents(t, 11)).toMatchObject({ father: { id: 12 }, mother: { id: 8 } })
  })
  it('does not count a step-parent or their forebears as ancestors', () => {
    expect([...ancestorsOf(t, 3).keys()].sort()).toEqual([1, 2])
    expect([...ancestorsOf(t, 7).keys()].sort()).toEqual([5, 6, 8])
  })
  it('names step and adoptive relationships', () => {
    expect(relationship(t, 3, 4)).toBe('Stepfather')
    expect(relationship(t, 4, 3)).toBe('Stepson')
    expect(relationship(t, 3, 1)).toBe('Father')
    expect(relationship(t, 7, 6)).toBe('Mother')
  })
  it('words each tie for the parent, the child and the heading on a person’s page', () => {
    expect(parentLinks(t, 3).map(parentWord)).toEqual(['Stepfather', 'Mother', 'Father'])
    expect(childLinks(t, 4).map(childWord)).toEqual(['Stepson'])
    expect(childLinks(t, 6).map(childWord)).toEqual(['Adopted daughter', 'Adopted son'])
    expect(parentGroups(t, 3).map((g) => [g.heading, g.people.map((p) => p.id)])).toEqual([['Parents', [2, 1]], ['Step-parents', [4]]])
    expect(parentGroups(t, 1)).toEqual([])
  })
  it('counts an adopted child as a descendant, and a stepchild as neither', () => {
    expect(lineChildrenOf(t, 4)).toEqual([])
    expect(lineChildrenOf(t, 5).map((c) => c.id)).toEqual([7, 10])
    expect([...descendantsOf(t, 9).keys()]).toEqual([4])
  })
  it('knows which children are a parent’s by birth', () => {
    expect(birthChildrenOf(t, 2).map((c) => c.id)).toEqual([3])
    expect(birthChildrenOf(t, 4)).toEqual([])
    expect(birthChildrenOf(t, 5)).toEqual([])
    expect(birthChildrenOf(t, 8).map((c) => c.id)).toEqual([7, 11])
    expect(birthChildrenOf(t, 12)).toEqual([])
  })
})

describe('heritage', () => {
  it('weights each line by generation and falls back to descendants’ countries', () => {
    const b = new TreeBuilder()
    b.t.places[1] = { id: 1, name: 'Bonn, Germany', parts: ['Bonn', 'Germany'], country: 'Germany', key: 'bonn|Germany' }
    b.t.places[2] = { id: 2, name: 'Cork, Ireland', parts: ['Cork', 'Ireland'], country: 'Ireland', key: 'cork|Ireland' }
    b.person(1, 'Root', 'X', 'F').person(2, 'Dad', 'X', 'M').person(3, 'Mom', 'Y', 'F')
    b.family(2, 3, [1])
    b.t.events[b.t.people[2].birthEventId = b.event(2, 'Birth', yearDate(1900))].placeId = 1
    b.t.events[b.t.people[3].birthEventId = b.event(3, 'Birth', yearDate(1901))].placeId = 2
    expect(heritageBreakdown(b.t, 1)).toEqual([
      { name: 'Germany', value: 50 },
      { name: 'Ireland', value: 50 },
    ])
  })
})

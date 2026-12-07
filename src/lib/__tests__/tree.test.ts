import { describe, expect, it } from 'vitest'
import { TreeBuilder, yearDate } from './fixtures'
import { ancestorsOf, relationship, searchPeople } from '../tree'
import { heritageBreakdown } from '../stats'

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

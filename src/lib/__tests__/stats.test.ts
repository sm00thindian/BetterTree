import { describe, expect, it } from 'vitest'
import { detailFacts } from '../stats'
import { TreeBuilder, yearDate } from './fixtures'

// Fictional families only.
describe('detailFacts', () => {
  it('counts the job, not a paragraph of notes, and ignores capitals', () => {
    const b = new TreeBuilder()
    b.person(1, 'Ezra', 'Ashby', 'M').person(2, 'Mara', 'Lisle', 'F').person(3, 'Jude', 'Corwin', 'M').person(4, 'Wren', 'Ashby', 'F')
    const fact = (personId: number, type: string, details: string) => (b.t.events[b.event(personId, type, yearDate(1900))].details = details)
    fact(1, 'Occupation', 'Farmer')
    fact(2, 'Census', 'Occupation: farmer; Marital Status: Married')
    fact(3, 'Occupation', 'Deputy Constable, Ashby County (signed court papers as Deputy Constable; date not given by the archivist).')
    fact(4, 'Occupation', 'None')
    fact(4, 'Religion', 'Lutheran')
    expect(detailFacts(b.t).occupation).toEqual([
      { name: 'Farmer', value: 2, people: [1, 2] },
      { name: 'Deputy Constable', value: 1, people: [3] },
    ])
    expect(detailFacts(b.t).religion).toEqual([{ name: 'Lutheran', value: 1, people: [4] }])
  })
})

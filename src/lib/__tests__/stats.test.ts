import { describe, expect, it } from 'vitest'
import { detailFacts, heritageBreakdown, personCountry, placedCountry, trendLine } from '../stats'
import { TreeBuilder, yearDate } from './fixtures'

describe('trendLine', () => {
  const at = (ys: number[]) => ys.map((y, x) => ({ x, y }))

  it('runs from the first point to the last', () => {
    expect(trendLine(at([1, 2, 3]))).toEqual([{ x: 0, y: 1 }, { x: 2, y: 3 }])
    expect(trendLine(at([4, 4, 4]))).toEqual([{ x: 0, y: 4 }, { x: 2, y: 4 }])
  })

  it('stops where it would leave the values the points have', () => {
    // The fit is y = 6.4 - 1.9x, which goes below zero before the last point
    const [start, end] = trendLine(at([9, 2, 1, 1, 0]))
    expect(start).toEqual({ x: 0, y: expect.closeTo(6.4) })
    expect(end.y).toBe(0)
    expect(end.x).toBeCloseTo(3.37, 2)
  })

  it('needs three points', () => {
    expect(trendLine(at([1, 2]))).toEqual([])
  })
})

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

describe('placedCountry', () => {
  // Nico and Olga have no facts at all. Their son Piet was born in Italy in 1852 and his sister in France in
  // 1850, and Piet's own son Quin was born in Canada.
  const family = () => {
    const b = new TreeBuilder()
    const place = (id: number, name: string, country: string) => (b.t.places[id] = { id, name, parts: name.split(', '), country, key: `${id}|${country}` })
    place(1, 'Lucca, Italy', 'Italy')
    place(2, 'Lyon, France', 'France')
    place(3, 'Halifax, Canada', 'Canada')
    b.person(1, 'Nico', 'Vale', 'M').person(2, 'Olga', 'Marsh', 'F')
    b.person(3, 'Piet', 'Vale', 'M', yearDate(1852)).person(4, 'Rosa', 'Vale', 'F', yearDate(1850)).person(5, 'Quin', 'Vale', 'M', yearDate(1880))
    b.family(1, 2, [3, 4])
    b.family(3, undefined, [5])
    const bornAt = (personId: number, placeId: number) => (b.t.events[b.t.people[personId].birthEventId!].placeId = placeId)
    bornAt(3, 1)
    bornAt(4, 2)
    bornAt(5, 3)
    return b
  }
  const countryOf = (t: TreeBuilder['t']) => (id: number) => t.places[id]?.country

  it('takes a person with no country of their own from the earliest birth of a child, and says so', () => {
    const { t } = family()
    expect(placedCountry(t, t.people[2], countryOf(t))).toEqual({ country: 'France', fromChild: { child: t.people[4], placeId: 2, year: 1850 } })
    expect(placedCountry(t, t.people[1], countryOf(t))?.country).toBe('France')
    // A child whose birth has no place says nothing: the next one does
    delete t.events[t.people[4].birthEventId!].placeId
    expect(placedCountry(t, t.people[2], countryOf(t))).toEqual({ country: 'Italy', fromChild: { child: t.people[3], placeId: 1, year: 1852 } })
  })
  it('keeps a person’s own country, and marks only one taken from a child', () => {
    const { t } = family()
    expect(placedCountry(t, t.people[3], countryOf(t))).toEqual({ country: 'Italy' })
    // A fact of the parent's own with a place comes first, whatever the children say
    const b = family()
    b.t.events[b.event(2, 'Residence', yearDate(1860))].placeId = 3
    expect(placedCountry(b.t, b.t.people[2], countryOf(b.t))).toEqual({ country: 'Canada' })
  })
  it('reads the couple’s own marriage, and a census shared with them, before any child’s birth', () => {
    const b = family()
    b.t.events[b.event(1, 'Marriage', yearDate(1849), 'family')].placeId = 3
    for (const id of [1, 2]) expect(placedCountry(b.t, b.t.people[id], countryOf(b.t))).toEqual({ country: 'Canada' })
    const c = family()
    const census = c.t.events[c.event(3, 'Census', yearDate(1861))]
    census.placeId = 1
    census.shared = [{ personId: 2, role: 'Mother' }]
    c.t.people[2].sharedEventIds = [census.id]
    expect(placedCountry(c.t, c.t.people[2], countryOf(c.t))).toEqual({ country: 'Italy' })
    expect(placedCountry(c.t, c.t.people[1], countryOf(c.t))?.fromChild?.child.id).toBe(4)
    // A sealing is dated after death as a matter of course, and its temple is not where the couple lived
    const d = family()
    d.t.events[d.event(1, 'Sealed to Spouse (LDS)', yearDate(1990), 'family')].placeId = 3
    expect(placedCountry(d.t, d.t.people[2], countryOf(d.t))?.fromChild?.child.id).toBe(4)
  })
  it('goes one step only, and not by a step-child or an adopted one', () => {
    const b = family()
    // With the children's births unplaced, the grandson's birth in Canada does not reach the grandparents
    for (const id of [3, 4]) delete b.t.events[b.t.people[id].birthEventId!].placeId
    expect(placedCountry(b.t, b.t.people[2], countryOf(b.t))).toBeUndefined()
    const c = family()
    c.t.families[1].ties = { 3: { mother: 'step' }, 4: { father: 'adopted', mother: 'adopted' } }
    expect(placedCountry(c.t, c.t.people[2], countryOf(c.t))).toBeUndefined()
    expect(placedCountry(c.t, c.t.people[1], countryOf(c.t))).toEqual({ country: 'Italy', fromChild: { child: c.t.people[3], placeId: 1, year: 1852 } })
  })
  it('is for drawing only: nothing counted reads it', () => {
    const { t } = family()
    expect(personCountry(t, t.people[2], countryOf(t))).toBeUndefined()
    // Quin's line runs Canada, Italy and then ends: the great-grandparents add no France
    expect(heritageBreakdown(t, 5).map((r) => r.name)).not.toContain('France')
  })
})

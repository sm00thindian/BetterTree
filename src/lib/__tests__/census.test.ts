import { describe, expect, it } from 'vitest'
import { CENSUS_SCHEDULES, censusCountries, censusGrid, censusRecords, censusSurname, censusTable, takenIn } from '../census'
import { censusSearchUrl } from '../external'
import type { GDate, TreeData } from '../model'
import { TreeBuilder, yearDate } from './fixtures'

// Fictional families only.
const US = CENSUS_SCHEDULES.find((s) => s.country === 'United States')!
const CANADA = CENSUS_SCHEDULES.find((s) => s.country === 'Canada')!
const UK = CENSUS_SCHEDULES.find((s) => s.country === 'United Kingdom')!
const NORWAY = CENSUS_SCHEDULES.find((s) => s.country === 'Norway')!
const PLACES: Record<number, string> = { 1: 'United States', 2: 'Canada', 3: 'Norway' }
const countryOf = (id?: number) => (id === undefined ? undefined : PLACES[id])

class Family extends TreeBuilder {
  at(personId: number, type: string, date: GDate, placeId?: number, ownerType: 'person' | 'family' = 'person') {
    const id = this.event(personId, type, date, ownerType)
    this.t.events[id].placeId = placeId
    return id
  }
  /** Put the birth and death facts of a person in a place */
  home(personId: number, placeId: number) {
    for (const id of this.t.people[personId].eventIds) this.t.events[id].placeId ??= placeId
    return this
  }
  cite(eventId: number, title: string, page?: string) {
    const id = Object.keys(this.t.citations).length + 1
    this.t.sources[id] = { id, name: title, citationIds: [id] }
    this.t.citations[id] = { id, sourceId: id, page, urls: [] }
    this.t.events[eventId].citationIds.push(id)
  }
}

const cellsOf = (t: TreeData, schedule = US, ids = Object.keys(t.people).map(Number)) => {
  const grid = censusGrid(
    t,
    schedule,
    ids.map((id) => t.people[id]),
    countryOf,
  )
  return Object.fromEntries(grid.rows.map((r) => [r.person.id, Object.fromEntries(grid.years.map((y, i) => [y, r.cells[i]]).filter(([, c]) => c !== 'none'))]))
}

describe('the censuses a tree has for a person', () => {
  it('reads a Census fact, a Residence cited to a census, and any fact cited to a census with a year in its title or text', () => {
    const b = new Family().person(1, 'Ada', 'Fenn', 'F', yearDate(1850), yearDate(1930))
    b.at(1, 'Census', yearDate(1860), 1)
    b.cite(b.at(1, 'Residence', yearDate(1870), 1), 'Kent County census returns, 1850-1900')
    b.cite(b.t.people[1].birthEventId!, '1880 United States Federal Census')
    b.cite(b.t.people[1].deathEventId!, 'United States census, Kent County, Iowa', '1900 census, household of Ada Fenn')
    b.cite(b.at(1, 'Residence', yearDate(1910), 1), 'United States Federal Census', 'Year: 1910; Census Place: Ashby, Kent, Iowa; Roll: 1920')
    b.at(1, 'Census 1920', yearDate(0))
    // None a census year: a Residence from a city directory, a census source that names no single year on a fact
    // that is not a residence, and a year in a citation that is only when it was looked up
    b.cite(b.at(1, 'Residence', yearDate(1905), 1), 'Ashby city directory')
    b.cite(b.at(1, 'Occupation', yearDate(1915), 1), 'Kent County census returns, 1850-1900')
    b.cite(b.at(1, 'Occupation', yearDate(1916), 1), 'United States census, Kent County, Iowa', 'Sheet 4, line 12; viewed 2019')
    expect(censusRecords(b.t, b.t.people[1], countryOf).map((r) => r.year)).toEqual([1860, 1870, 1880, 1900, 1910, 1920])
  })

  it('reads the census year from what was copied out of the record, and not a birth or arrival year in it', () => {
    const b = new Family().person(1, 'Ada', 'Fenn', 'F', yearDate(1850), yearDate(1930))
    b.cite(b.at(1, 'Residence', yearDate(0), 1), 'Kent County census returns, 1850-1900')
    b.t.citations[1].text = 'Name: Ada Fenn\nBirth Year: 1850\nImmigration Year: 1871\nCensus Year: 1885'
    // The page reference says which census it is, whatever the transcription goes on to say
    b.cite(b.at(1, 'Residence', yearDate(0), 1), 'United States census, Kent County, Iowa', '1900 census, household of Ada Fenn')
    b.t.citations[2].text = 'Year: 1899; Ada Fenn, head'
    expect(censusRecords(b.t, b.t.people[1], countryOf).map((r) => r.year)).toEqual([1885, 1900])
  })

  it('counts a census shared with the rest of the household for each of them, and no other shared fact', () => {
    const b = new Family().person(1, 'Ada', 'Fenn', 'F', yearDate(1850), yearDate(1930)).person(2, 'Bo', 'Fenn', 'M', yearDate(1875)).person(3, 'Cy', 'Dale', 'M', yearDate(1850))
    b.share(b.at(1, 'Census', yearDate(1880), 1), 2, 'Son')
    // Witnessing a will that is cited to a census says nothing of where the witness was counted
    const will = b.at(1, 'Will', yearDate(1900), 1)
    b.cite(will, '1900 United States Federal Census')
    b.share(will, 3, 'Witness')
    expect(censusRecords(b.t, b.t.people[2], countryOf)).toEqual([{ year: 1880, country: 'United States' }])
    expect(censusRecords(b.t, b.t.people[3], countryOf)).toEqual([])
    // Bo has no death in the tree: the shared census is a sign of him, in that country
    expect(cellsOf(b.t)[2][1880]).toBe('found')
  })

  it('counts a census fact recorded on the couple for both of them', () => {
    const b = new Family().person(1, 'Ada', 'Fenn', 'F', yearDate(1850)).person(2, 'Hugh', 'Marsh', 'M', yearDate(1848))
    const fam = b.family(2, 1, [])
    b.at(fam, 'Census', yearDate(1880), 1, 'family')
    expect(censusRecords(b.t, b.t.people[1], countryOf)).toEqual([{ year: 1880, country: 'United States' }])
    expect(censusRecords(b.t, b.t.people[2], countryOf)).toEqual([{ year: 1880, country: 'United States' }])
  })
})

describe('the census grid', () => {
  it('marks found and still to find across a known life, and nothing outside it', () => {
    const b = new Family().person(1, 'Ada', 'Fenn', 'F', yearDate(1852), yearDate(1907)).home(1, 1)
    b.at(1, 'Census', yearDate(1870), 1)
    b.at(1, 'Census', yearDate(1900), 1)
    expect(cellsOf(b.t)[1]).toEqual({ 1860: 'missing', 1870: 'found', 1880: 'missing', 1890: 'lost', 1900: 'found' })
  })

  it('expects only a grown man by name where a census named just the head of the household', () => {
    const b = new Family().person(1, 'Hugh', 'Marsh', 'M', yearDate(1802), yearDate(1869)).home(1, 1).person(2, 'Ada', 'Fenn', 'F', yearDate(1802), yearDate(1869)).home(2, 1)
    expect(cellsOf(b.t)[1]).toEqual({ 1810: 'maybe', 1820: 'maybe', 1830: 'missing', 1840: 'missing', 1850: 'missing', 1860: 'missing' })
    expect(cellsOf(b.t)[2]).toEqual({ 1810: 'maybe', 1820: 'maybe', 1830: 'maybe', 1840: 'maybe', 1850: 'missing', 1860: 'missing' })
  })

  it('only says maybe for the census year of a birth or death', () => {
    const b = new Family().person(1, 'Ada', 'Fenn', 'F', yearDate(1850), yearDate(1880)).home(1, 1)
    expect(cellsOf(b.t)[1]).toEqual({ 1850: 'maybe', 1860: 'missing', 1870: 'missing', 1880: 'maybe' })
  })

  it('does not go looking after the last sign of life when no death is recorded', () => {
    const b = new Family().person(1, 'Ada', 'Fenn', 'F', yearDate(1850)).person(2, 'Ines', 'Fenn', 'F', yearDate(1875)).home(1, 1)
    b.family(undefined, 1, [2])
    // Alive for certain until a child was born in 1875. After that the tree does not say, so only the next
    // census is suggested. (1890 is lost, so a maybe there is not worth a mark.)
    expect(cellsOf(b.t, US, [1])[1]).toEqual({ 1850: 'maybe', 1860: 'missing', 1870: 'missing', 1880: 'maybe' })
  })
  it('does not take an ordinance or a funeral dated long afterwards as a sign of life', () => {
    const b = new Family().person(1, 'Ada', 'Fenn', 'F', yearDate(1850)).person(2, 'Ines', 'Fenn', 'F', yearDate(1875)).home(1, 1)
    b.family(undefined, 1, [2])
    b.at(1, 'LDS Baptism', yearDate(1941), 1)
    b.at(1, 'Funeral', yearDate(1921), 1)
    expect(cellsOf(b.t, US, [1])[1]).toEqual({ 1850: 'maybe', 1860: 'missing', 1870: 'missing', 1880: 'maybe' })
    // A will is written in life
    b.at(1, 'Will', yearDate(1881), 1)
    expect(cellsOf(b.t, US, [1])[1]).toMatchObject({ 1870: 'missing', 1880: 'missing' })
  })
  it('does not move a person to where an ordinance was held long after they died', () => {
    const b = new Family().person(1, 'Ada', 'Fenn', 'F', yearDate(1820), yearDate(1890)).home(1, 2)
    const before = cellsOf(b.t, CANADA, [1])[1]
    expect(before).toMatchObject({ 1861: 'missing', 1881: 'missing' })
    b.at(1, 'LDS Baptism', yearDate(1995), 1)
    expect(cellsOf(b.t, CANADA, [1])[1]).toEqual(before)
  })

  it('uses a marriage and children when there is no birth date', () => {
    const b = new Family().person(1, 'Hugh', 'Marsh', 'M', undefined, yearDate(1895)).person(2, 'Ines', 'Marsh', 'F', yearDate(1868))
    const fam = b.family(1, undefined, [2])
    b.at(fam, 'Marriage', yearDate(1859), 1, 'family')
    b.t.events[b.t.people[1].deathEventId!].placeId = 1
    expect(cellsOf(b.t, US, [1])[1]).toEqual({ 1860: 'missing', 1870: 'missing', 1880: 'missing', 1890: 'lost' })
  })

  it('expects a census only where the tree places the person', () => {
    const b = new Family().person(1, 'Olav', 'Lien', 'M', yearDate(1840), yearDate(1915))
    b.t.events[b.t.people[1].birthEventId!].placeId = 3
    b.t.events[b.t.people[1].deathEventId!].placeId = 1
    b.at(1, 'Immigration', yearDate(1868), 1)
    // The arrival dates the move: in Norway until 1868, in the United States after it
    expect(cellsOf(b.t)[1]).toEqual({ 1870: 'missing', 1880: 'missing', 1890: 'lost', 1900: 'missing', 1910: 'missing' })
    expect(cellsOf(b.t, NORWAY)[1]).toEqual({ 1865: 'missing' })
    expect(cellsOf(b.t, CANADA)[1]).toBeUndefined()
  })

  it('says maybe between two countries when nothing dates the move', () => {
    const b = new Family().person(1, 'Olav', 'Lien', 'M', yearDate(1840), yearDate(1915))
    b.t.events[b.t.people[1].birthEventId!].placeId = 3
    b.t.events[b.t.people[1].deathEventId!].placeId = 1
    expect(cellsOf(b.t)[1]).toEqual({ 1850: 'maybe', 1860: 'maybe', 1870: 'maybe', 1880: 'maybe', 1900: 'maybe', 1910: 'maybe' })
    expect(cellsOf(b.t, NORWAY)[1]).toEqual({ 1865: 'maybe', 1875: 'maybe', 1891: 'maybe', 1900: 'maybe', 1910: 'maybe' })
  })

  it('says maybe, not missing, for someone the tree does not place anywhere', () => {
    const b = new Family().person(1, 'Ada', 'Fenn', 'F', yearDate(1852), yearDate(1875))
    expect(cellsOf(b.t)[1]).toEqual({ 1860: 'maybe', 1870: 'maybe' })
  })

  it('files a census of another country, or one outside the list, under "other"', () => {
    const b = new Family().person(1, 'Ada', 'Fenn', 'F', yearDate(1845), yearDate(1900)).home(1, 1)
    b.at(1, 'Census', yearDate(1852), 2)
    b.at(1, 'Census', yearDate(1885), 1)
    const us = censusGrid(b.t, US, [b.t.people[1]], countryOf)
    expect(us.rows[0].other).toEqual(['1852 (Canada)', '1885'])
    // The 1851 census of Canada was taken into 1852
    expect(cellsOf(b.t, CANADA)[1]).toMatchObject({ 1851: 'found' })
  })

  it('counts a census that does not say where it was taken only where the person was', () => {
    const b = new Family().person(1, 'Ada', 'Fenn', 'F', yearDate(1880), yearDate(1950)).home(1, 2)
    // Canada, the United Kingdom and Ireland all counted in 1911
    b.cite(b.t.people[1].birthEventId!, '1911 census returns')
    expect(cellsOf(b.t, CANADA)[1]).toMatchObject({ 1911: 'found' })
    expect(cellsOf(b.t, UK)[1]).toBeUndefined()
  })

  it('leaves out people with nothing to show and years nobody needs', () => {
    const b = new Family().person(1, 'Ada', 'Fenn', 'F', yearDate(1852), yearDate(1875)).home(1, 1).person(2, 'Nobody', 'Known', 'U')
    const grid = censusGrid(b.t, US, Object.values(b.t.people), countryOf)
    expect(grid.rows.map((r) => r.person.id)).toEqual([1])
    expect(grid.years).toEqual([1860, 1870])
    expect(grid.totals).toMatchObject({ missing: 2, found: 0 })
    expect(censusTable(grid, (p) => p.fullName)).toEqual([
      ['Person ID', 'Person', 'Born', 'Died', 1860, 1870, 'Other censuses', 'Found', 'To find'],
      [1, 'Ada Fenn', 1852, 1875, 'to find', 'to find', '', 0, 2],
    ])
  })

  it('offers the countries the tree has places in, most used first', () => {
    const b = new Family().person(1, 'Ada', 'Fenn', 'F', yearDate(1852), yearDate(1875)).home(1, 2).person(2, 'Olav', 'Lien', 'M', yearDate(1840)).home(2, 3)
    expect(censusCountries(b.t, countryOf).map((s) => s.country)).toEqual(['Canada', 'Norway'])
  })
})

describe('looking a person up in a census', () => {
  it('uses the married surname once the tree shows a wife married, where that was the custom', () => {
    const b = new Family().person(1, 'Ada', 'Fenn', 'F', yearDate(1850)).person(2, 'Carl', 'Holt', 'M').person(3, 'Emil', 'Rask', 'M').person(4, 'Ida', 'Rask', 'F', yearDate(1885))
    b.at(b.family(2, 1, []), 'Marriage', yearDate(1872), undefined, 'family')
    // No marriage date for the second husband, only the child's birth
    b.family(3, 1, [4])
    const ada = b.t.people[1]
    expect([1870, 1880, 1900].map((y) => censusSurname(b.t, ada, US, y))).toEqual(['Fenn', 'Holt', 'Rask'])
    expect(censusSurname(b.t, ada, NORWAY, 1900)).toBe('Fenn')
    expect(censusSurname(b.t, b.t.people[2], US, 1900)).toBe('Holt')
  })
  it('does not take a stepchild’s birth as a sign that the couple were married by then', () => {
    const b = new Family().person(1, 'Ada', 'Fenn', 'F', yearDate(1840)).person(2, 'Carl', 'Holt', 'M').person(3, 'Emil', 'Rask', 'M', yearDate(1862)).person(4, 'Ida', 'Holt', 'F', yearDate(1878))
    const f = b.family(2, 1, [3, 4])
    b.t.families[f].ties = { 3: { father: 'step' } }
    expect([1870, 1880].map((y) => censusSurname(b.t, b.t.people[1], US, y))).toEqual(['Fenn', 'Holt'])
  })
  it('asks for the years the census was taken, the country and the birth years, and no more', () => {
    const b = new Family().person(1, 'Ada Marie', 'Fenn', 'F', yearDate(1840), yearDate(1900))
    const asked = new URL(censusSearchUrl(b.t, b.t.people[1], 'Fenn', 'Canada', takenIn(CANADA, 1851)))
    expect(asked.origin + asked.pathname).toBe('https://www.familysearch.org/search/record/results')
    expect(Object.fromEntries(asked.searchParams)).toEqual({
      'q.givenName': 'Ada Marie',
      'q.surname': 'Fenn',
      'q.birthLikeDate.from': '1838',
      'q.birthLikeDate.to': '1842',
      'q.residencePlace': 'Canada',
      'q.residenceDate.from': '1851',
      'q.residenceDate.to': '1852',
    })
  })
})

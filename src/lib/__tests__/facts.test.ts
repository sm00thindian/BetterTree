import { describe, expect, it } from 'vitest'
import { toCsv } from '../csv'
import { factRows, factTable, factTypes, searchFacts } from '../facts'
import type { Person } from '../model'
import { parseRMDate } from '../rmdate'
import { TreeBuilder, yearDate } from './fixtures'

// Fictional families only.
function fenns() {
  const b = new TreeBuilder().person(1, 'Ada', 'Fenn', 'F', yearDate(1850), yearDate(1920)).person(2, 'Hugh', 'Marsh', 'M', yearDate(1848)).person(3, 'Ines', 'Marsh', 'F', yearDate(1990))
  const fam = b.family(2, 1, [3])
  b.t.places[1] = { id: 1, name: 'Ashby, Kent County, Iowa, USA', parts: [], key: '' }
  const census = b.event(1, 'Census', yearDate(1880, 6, 1))
  Object.assign(b.t.events[census], { placeId: 1, site: 'Mill Road', details: 'Occupation: Weaver', note: 'Checked against the film.', citationIds: [7, 8] })
  b.event(2, 'Census', yearDate(1870))
  b.event(fam, 'Marriage', yearDate(1872, 5), 'family')
  b.event(3, 'Census', yearDate(2000))
  return b.t
}
const nobody = () => false

describe('facts as rows', () => {
  it('lists fact types by how often they are used', () => {
    expect(factTypes(fenns())).toEqual([
      { type: 'Birth', count: 3 },
      { type: 'Census', count: 3 },
      { type: 'Death', count: 1 },
      { type: 'Marriage', count: 1 },
    ])
  })

  it('gives one row per fact of the chosen type, oldest first', () => {
    const rows = factRows(fenns(), { type: 'Census', isHidden: nobody })
    expect(rows.map((r) => [r.person, r.year])).toEqual([
      ['Hugh Marsh', 1870],
      ['Ada Fenn', 1880],
      ['Ines Marsh', 2000],
    ])
    expect(rows[1]).toMatchObject({ personId: 1, born: 1850, died: 1920, date: '1 Jun 1880', sortDate: 18800601, place: 'Ashby, Kent County, Iowa, USA', site: 'Mill Road', details: 'Occupation: Weaver', sources: 2 })
    // A date with only a year still sorts, with zeros for what is not known
    expect(rows[0].sortDate).toBe(18700000)
  })

  it('names both partners of a family fact, and keeps it when either is asked for', () => {
    const t = fenns()
    const [marriage] = factRows(t, { type: 'Marriage', isHidden: nobody })
    expect(marriage).toMatchObject({ person: 'Hugh Marsh', personId: 2, partner: 'Ada Fenn', partnerId: 1, sortDate: 18720500 })
    expect(factRows(t, { type: 'Marriage', only: new Set([1]), isHidden: nobody })).toHaveLength(1)
    expect(factRows(t, { type: 'Marriage', only: new Set([3]), isHidden: nobody })).toHaveLength(0)
    expect(factRows(t, { only: new Set([3]), isHidden: nobody }).map((r) => r.type)).toEqual(['Birth', 'Census'])
  })

  it('says who a fact is shared with, and counts it for them', () => {
    const t = fenns()
    const census = Object.values(t.events).find((e) => e.type === 'Census' && e.ownerId === 3)!
    census.shared = [{ personId: 1, role: 'Mother' }, { name: 'Tom Reed', role: 'Lodger' }]
    const shared = (isHidden: (p?: Person) => boolean) => factRows(t, { type: 'Census', isHidden }).find((r) => r.eventId === census.id)!.shared
    expect(shared(nobody)).toBe('Ada Fenn (Mother); Tom Reed (Lodger)')
    // Someone hidden as living is not named in another person's row either
    expect(shared((p) => p?.id === 1)).toBe('Living person (Mother); Tom Reed (Lodger)')
    expect(factRows(t, { type: 'Census', only: new Set([1]), isHidden: nobody }).map((r) => r.eventId)).toContain(census.id)
  })

  it('places a quarter date at the start of its quarter, where RootsMagic sorts it', () => {
    const t = fenns()
    const census = Object.values(t.events).find((e) => e.type === 'Census' && e.ownerId === 3)!
    census.date = parseRMDate('R.+18750300..+00000000..')
    const rows = factRows(t, { type: 'Census', isHidden: nobody })
    expect(rows.find((r) => r.eventId === census.id)!.sortDate).toBe(18750700)
    expect(rows.map((r) => r.year)).toEqual([1870, 1875, 1880])
  })

  it('gives nothing about a hidden living person but the fact type', () => {
    const hidden = (p?: Person) => p?.id === 3
    const row = factRows(fenns(), { type: 'Census', isHidden: hidden }).find((r) => r.masked)!
    expect(row).toMatchObject({ person: 'Living person', personId: undefined, born: undefined, date: '', year: undefined, sortDate: undefined, place: '', details: '', note: '' })
    expect(factTable([row])[1].join('|')).toBe('Census||Living person||||||||||||||')
  })

  it('leaves notes out of the spreadsheet unless they are asked for', () => {
    const rows = factRows(fenns(), { type: 'Census', isHidden: nobody })
    expect(factTable(rows)[0]).toEqual(['Fact type', 'Person ID', 'Person', 'Partner ID', 'Partner', 'Born', 'Died', 'Date', 'Year', 'Sort date', 'Place', 'Place details', 'Description', 'Shared with', 'Sources', 'Proof', 'Private'])
    expect(JSON.stringify(factTable(rows))).not.toContain('Checked against the film')
    const withNotes = factTable(rows, { notes: true })
    expect(withNotes[0].at(-1)).toBe('Note')
    expect(withNotes[2].at(-1)).toBe('Checked against the film.')
  })
})

describe('toCsv', () => {
  it('quotes every field, doubles quotes and keeps accents readable in Excel', () => {
    const csv = toCsv([
      ['Name', 'Note'],
      ['Hélène "Nell" Fenn', 'line one\nline two'],
      [12, undefined],
    ])
    expect(csv.charCodeAt(0)).toBe(0xfeff)
    expect(csv.slice(1)).toBe('"Name","Note"\r\n"Hélène ""Nell"" Fenn","line one\nline two"\r\n"12",""\r\n')
  })

  it('stops a spreadsheet from running text as a formula', () => {
    const csv = toCsv([['=HYPERLINK("http://example.test")', '+1 555', '-unknown-', '@home', -5, 'a=b']])
    expect(csv.slice(1)).toBe(`"'=HYPERLINK(""http://example.test"")","'+1 555","'-unknown-","'@home","-5","a=b"\r\n`)
  })
})

describe('searchFacts', () => {
  it('finds every word in what a row shows, whatever the accents, and nothing of a masked row', () => {
    const b = new TreeBuilder().person(1, 'Zoé', 'Fenn', 'F', yearDate(1850)).person(2, 'Carl', 'Holt', 'M', yearDate(1860))
    const all = factRows(b.t, { isHidden: () => false })
    expect(searchFacts(all, 'zoe 1850').map((r) => r.personId)).toEqual([1])
    expect(searchFacts(all, 'zoe 1860')).toEqual([])
    expect(searchFacts(all, '  ')).toBe(all)
    const masked = factRows(b.t, { isHidden: (p) => p?.id === 2 })
    expect(searchFacts(masked, 'holt')).toEqual([])
    expect(searchFacts(masked, '1860')).toEqual([])
  })
})

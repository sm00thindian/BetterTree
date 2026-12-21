import { describe, expect, it } from 'vitest'
import { TreeBuilder, yearDate } from './fixtures'
import { groupShares, heritageConnections, INDIGENOUS, indigenousLand, indigenousRecordNations, NATION_NOT_NAMED, personGroups, recordedHeritage, recordEvidence } from '../heritage'
import { historyFor } from '../../data/history'

// Fictional families only.

/** Root (1) with parents 2 and 3; 2's parents are 4 and 5. */
function family() {
  const b = new TreeBuilder()
  b.person(1, 'Wren', 'Ashby', 'F', yearDate(1990))
  b.person(2, 'Tobin', 'Ashby', 'M', yearDate(1960))
  b.person(3, 'Mara', 'Lisle', 'F', yearDate(1962))
  b.person(4, 'Ezra', 'Ashby', 'M', yearDate(1930))
  b.person(5, 'Hale', 'Corwin', 'F', yearDate(1932))
  b.family(2, 3, [1])
  b.family(4, 5, [2])
  return b
}

function fact(b: TreeBuilder, personId: number, type: string, details: string) {
  b.t.events[b.event(personId, type, yearDate(1950))].details = details
}

function cite(b: TreeBuilder, personId: number, sourceName: string) {
  const sid = Object.keys(b.t.sources).length + 1
  const cid = Object.keys(b.t.citations).length + 1
  b.t.sources[sid] = { id: sid, name: sourceName, citationIds: [cid] }
  b.t.citations[cid] = { id: cid, sourceId: sid, urls: [] }
  b.t.people[personId].citationIds.push(cid)
}

describe('recorded heritage', () => {
  it('reads dedicated and custom facts, and "Label: value" text in other facts', () => {
    const b = family()
    fact(b, 4, 'Tribe', 'Wenonah Band')
    fact(b, 4, 'Census', 'Race: Indian; Degree of blood: 1/2')
    fact(b, 5, 'Ethnicity', 'Ethnicity: Lowland Scots')
    fact(b, 5, 'Residence', 'Farm on the river')
    expect(recordedHeritage(b.t, b.t.people[4])).toEqual([
      { label: 'Tribe', value: 'Wenonah Band', group: true },
      { label: 'Race', value: 'Indian', group: false },
      { label: 'Degree of blood', value: '1/2', group: false },
    ])
    expect(personGroups(b.t, b.t.people[5])).toEqual(['Lowland Scots'])
  })

  it('ignores empty placeholders and repeats', () => {
    const b = family()
    fact(b, 4, 'Ethnicity', 'unknown')
    fact(b, 4, 'Origin', 'Vale folk')
    fact(b, 4, 'Origin', 'vale  folk')
    expect(personGroups(b.t, b.t.people[4])).toEqual(['Vale folk'])
  })
})

describe('Indigenous records', () => {
  it('recognizes record collections and keeps the nation as the title spells it', () => {
    expect(indigenousRecordNations('Register of the Half-Breed Chippewas, 1839')).toEqual(['Chippewa'])
    expect(indigenousRecordNations('Durant Roll of the Ottawa and Chippewa, 1908')).toEqual(['Ottawa', 'Chippewa'])
    expect(indigenousRecordNations('U.S., Indian Census Rolls, 1885-1940')).toEqual([])
    expect(indigenousRecordNations('Treaty with the Menominee, 1831')).toEqual(['Menominee'])
  })

  it('does not mistake other records for Indigenous ones', () => {
    for (const t of ['Indiana, U.S., Marriages, 1810-2001', 'British Indian Army Lists', '1900 United States Federal Census', 'Ottawa, Ontario, City Directories', 'Creek County Deeds'])
      expect(indigenousRecordNations(t), t).toBeUndefined()
  })

  it('finds people cited directly or through their own events', () => {
    const b = family()
    cite(b, 4, 'U.S., Indian Census Rolls, 1885-1940')
    const ev = b.event(5, 'Residence', yearDate(1940))
    cite(b, 3, 'Treaty with the Menominee, 1831')
    // Move 3's citation onto 5's event
    b.t.events[ev].citationIds.push(...b.t.people[3].citationIds.splice(0))
    const found = recordEvidence(b.t)
    expect(found.get(4)).toEqual({ sourceIds: [1], groups: [NATION_NOT_NAMED] })
    expect(found.get(5)).toEqual({ sourceIds: [2], groups: ['Menominee'] })
    expect(found.has(3)).toBe(false)
  })
})

describe('group shares', () => {
  it('counts recorded groups by line, and leaves the rest as not recorded', () => {
    const b = family()
    fact(b, 4, 'Tribe', 'Wenonah Band')
    fact(b, 5, 'Ethnicity', 'Lowland Scots')
    const shares = groupShares(b.t, 1)
    expect(shares.map(({ name, value, fromRecords, unknown }) => ({ name, value, fromRecords, unknown }))).toEqual([
      { name: 'Wenonah Band', value: 25, fromRecords: undefined, unknown: undefined },
      { name: 'Lowland Scots', value: 25, fromRecords: undefined, unknown: undefined },
      { name: 'Not recorded', value: 50, fromRecords: undefined, unknown: true },
    ])
    expect(shares[0].people).toEqual([4])
  })

  it('carries a parent’s group up their unrecorded line, but never the root’s own', () => {
    const b = family()
    fact(b, 1, 'Ethnicity', 'River people')
    fact(b, 2, 'Ethnicity', 'Hill people')
    const shares = groupShares(b.t, 1)
    expect(shares.map((s) => [s.name, s.value])).toEqual([
      ['Hill people', 50],
      ['Not recorded', 50],
    ])
  })

  it('adds ancestors named in records only when asked, marked as from records', () => {
    const b = family()
    fact(b, 5, 'Ethnicity', 'Lowland Scots')
    cite(b, 4, 'Register of the Half-Breed Chippewas, 1839')
    cite(b, 5, 'Register of the Half-Breed Chippewas, 1839')
    expect(groupShares(b.t, 1).map((s) => s.name)).toEqual(['Lowland Scots', 'Not recorded'])
    const withRecords = groupShares(b.t, 1, { withRecords: true })
    // A recorded group wins over record evidence for the same person
    expect(withRecords.map((s) => [s.name, s.value, !!s.fromRecords])).toEqual([
      ['Lowland Scots', 25, false],
      ['Chippewa', 25, true],
      ['Not recorded', 50, false],
    ])
  })

  it('leaves out hidden people', () => {
    const b = family()
    fact(b, 2, 'Ethnicity', 'Hill people')
    expect(groupShares(b.t, 1, { hidden: (p) => p.id === 2 }).map((s) => s.name)).toEqual(['Not recorded'])
  })
})

describe('Indigenous land', () => {
  it('recognizes reserves, reservations, unceded and Indian Territory by name', () => {
    for (const name of ['Wikwemikong, Ontario, Canada', 'Wenonah Indian Reserve No. 3, Ontario', 'Lake Wenonah I.R. 12, Ontario', 'Wenonah First Nation, Ontario', 'Wenonah Reservation, Wisconsin, USA', 'Indian Territory, Oklahoma, USA'])
      expect(indigenousLand(name), name).toBeTruthy()
  })

  it('leaves other places alone', () => {
    for (const name of ['Western Reserve, Ohio, USA', 'Fort Wenonah Military Reservation, Kansas', 'Sault Ste. Marie, Ontario, Canada', 'Indiana, USA', 'Ottawa, Ontario, Canada', 'Reserve, Louisiana, USA'])
      expect(indigenousLand(name), name).toBeUndefined()
  })
})

describe('heritage connections and history', () => {
  it('collects groups and record nations from a person and their recent ancestors', () => {
    const b = family()
    fact(b, 5, 'Tribe', 'Wenonah Band')
    cite(b, 4, 'Register of the Half-Breed Chippewas, 1839')
    const c = heritageConnections(b.t, b.t.people[1])
    expect([...c].sort()).toEqual(['chippewa', INDIGENOUS, 'wenonah band'].sort())
    // Not past the generations asked for
    expect(heritageConnections(b.t, b.t.people[1], 1).has(INDIGENOUS)).toBe(false)
  })

  it('does not treat every recorded group as Indigenous', () => {
    const b = family()
    fact(b, 2, 'Ethnicity', 'Lowland Scots')
    expect([...heritageConnections(b.t, b.t.people[1])]).toEqual(['lowland scots'])
  })

  it('shows history tied to peoples only to families connected to them', () => {
    const titles = (c: Set<string>) => historyFor(1830, 1860, ['Canada', 'United States'], c).map((h) => h.title)
    expect(titles(new Set())).not.toContain('Robinson Treaties')
    expect(titles(new Set())).not.toContain('Indian Removal Act')
    expect(titles(new Set([INDIGENOUS]))).toContain('Indian Removal Act')
    expect(titles(new Set([INDIGENOUS]))).not.toContain('Robinson Treaties')
    expect(titles(new Set([INDIGENOUS, 'chippewa']))).toContain('Robinson Treaties')
    // Still bound to the countries of the person's life
    expect(historyFor(1830, 1860, ['United States'], new Set([INDIGENOUS, 'chippewa'])).map((h) => h.title)).not.toContain('Robinson Treaties')
  })
})

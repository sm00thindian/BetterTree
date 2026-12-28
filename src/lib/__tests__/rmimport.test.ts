import { describe, expect, it } from 'vitest'
import initSqlJs from 'sql.js'
import { importRootsMagic } from '../rmimport'
import { HOUSEHOLD, SCHEMA } from './schema'

describe('importRootsMagic', async () => {
  const SQL = await initSqlJs()
  const db = new SQL.Database()
  db.exec(SCHEMA)
  db.exec(HOUSEHOLD)
  const t = importRootsMagic(db, 'test.rmbackup', (p, f) => `${p}|${f}`)

  it('builds people with primary and alternate names', () => {
    expect(t.people[1].fullName).toBe('Ivan Moss Jr.')
    expect(t.people[2]).toMatchObject({ fullName: 'Ruth Lee', nickname: 'Ruthie', altNames: ['Ruth Moss'], note: 'Loved & remembered', sex: 'F' })
    expect(t.people[3].living).toBe(true)
    expect(t.rootPersonId).toBe(3)
  })
  it('links families and vital events', () => {
    expect(t.families[1]).toMatchObject({ fatherId: 1, motherId: 2, childIds: [3, 5] })
    expect(t.people[3].parentFamilyIds).toEqual([1, 2])
    expect(t.events[t.people[1].birthEventId!].date.display).toBe('14 Feb 1880')
    expect(t.events[t.people[1].deathEventId!].date.modifier).toBe('about')
    expect(t.events[3]).toMatchObject({ site: 'St. Mary Cemetery', placeId: 1 })
    expect(t.families[1].eventIds).toEqual([4])
    expect(t.events[4].date).toMatchObject({ year: 1905, month: 5, lang: 'fr' })
  })
  it('reads a place detail as the site, and files it under its place', () => {
    // A burial with only the cemetery filled in is still at the cemetery's town
    expect(t.events[7]).toMatchObject({ site: 'St. Mary Cemetery', placeId: 1 })
    expect(t.media[4].links).toEqual([{ type: 'place', placeId: 1 }])
  })
  it('names a temple without its code, and never as a place of its own', () => {
    expect(t.events[6].site).toBe('Ottawa Ontario')
    expect(t.events[6].placeId).toBeUndefined()
    expect(t.places[3]).toBeUndefined()
  })
  it('keeps how a child is tied to parents who are not theirs by birth', () => {
    expect(t.families[1].ties).toEqual({ 5: { father: 'adopted', mother: 'adopted' } })
    expect(t.families[2].ties).toEqual({ 3: { father: 'step', mother: undefined } })
  })
  it('cleans place names and infers countries', () => {
    expect(t.places[1]).toMatchObject({ name: 'Ottawa, Carleton, Ontario, Canada', country: 'Canada' })
    expect(t.places[2]).toBeUndefined()
  })
  it('resolves sources, citations (including name citations) and safe URLs only', () => {
    expect(t.sources[1]).toMatchObject({ author: 'Library & Archives', citationIds: [1] })
    expect(t.citations[1].page).toBe('District 12, p. 4')
    expect(t.citations[1].urls).toEqual([{ name: 'Record', url: 'https://example.org/record/1' }])
    expect(t.events[1].citationIds).toEqual([1])
    expect(t.people[2].citationIds).toEqual([1])
  })
  it('keys media by original path and links people', () => {
    expect(t.media[1]).toMatchObject({ blobKey: '?\\Users\\x\\media|ivan.jpg', kind: 'image', personIds: [1], category: 'portrait' })
    expect(t.media[2]).toMatchObject({ kind: 'document', personIds: [1, 2], category: 'document' })
  })
  it('explains record images through the citations they illustrate', () => {
    // Media 3 is attached only to citation 1, which supports Ivan's birth and Ruth's married name
    expect(t.media[3]).toMatchObject({ category: 'record', links: [{ type: 'citation', citationId: 1 }] })
    expect(t.media[3].personIds.sort()).toEqual([1, 2])
    // Record images never become someone's profile photo ahead of a portrait
    expect(t.people[1].mediaIds[0]).toBe(1)
  })
})

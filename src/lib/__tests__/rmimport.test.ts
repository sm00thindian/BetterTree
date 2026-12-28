import { describe, expect, it } from 'vitest'
import initSqlJs from 'sql.js'
import { importRootsMagic } from '../rmimport'
import { withoutPrivate } from '../privacy'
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
  it('reads what the owner marked private, and keeps a private alternate name apart', () => {
    expect(t.events[8]).toMatchObject({ type: 'Divorce', private: true })
    expect(t.events[1].private).toBeUndefined()
    expect(t.people[2]).toMatchObject({ altNames: ['Ruth Moss'], privateNames: ['Ru Lee'] })
  })
  it('keeps a disproven fact out of everything that is counted', () => {
    expect(t.events[9]).toBeUndefined()
    expect(t.disproven![9]).toMatchObject({ type: 'Birth', proof: 'disproven', citationIds: [1] })
    // It was marked primary, but it is not Ivan's birth
    expect(t.people[1].birthEventId).toBe(1)
    expect(t.people[1].eventIds).not.toContain(9)
    // Its picture stays with Ivan
    expect(t.media[6]).toMatchObject({ personIds: [1], links: [{ type: 'event', eventId: 9 }] })
    expect(t.events[10].proof).toBe('disputed')
    expect(t.events[11].proof).toBe('proven')
  })
  it('opens a file whose tables lack the newer columns', async () => {
    const SQL = await initSqlJs()
    const old = new SQL.Database()
    old.exec(SCHEMA)
    old.exec('DROP TABLE URLTable; DROP TABLE ConfigTable;')
    const o = importRootsMagic(old, 'old.rmbackup', (p, f) => `${p}|${f}`)
    expect(Object.keys(o.people)).toHaveLength(3)
    expect(o.events[1].private).toBeUndefined()
    expect(o.disproven).toEqual({})
    expect(o.rootPersonId).toBe(1)
  })
  it('marks what came with a private name or a private disproven fact, so a pack can leave it out', async () => {
    const SQL = await initSqlJs()
    const more = new SQL.Database()
    more.exec(SCHEMA)
    more.exec(HOUSEHOLD)
    // The private name "Ru Lee" is cited, and a divorce that is both private and disproven has a picture and a
    // place of its own. Every piece of text on a private row then carries one word.
    more.exec(`
      INSERT INTO CitationLinkTable VALUES (5,2,7,7);
      INSERT INTO PlaceTable VALUES (4,0,'Reno, Nevada',0);
      INSERT INTO EventTable VALUES (12,6,0,2,4,0,'D.+19210000..+00000000..',0,'','',1,2);
      INSERT INTO MultimediaTable VALUES (7,'?\\Users\\x\\media','rumour.jpg','','','');
      INSERT INTO MediaLinkTable VALUES (7,7,2,12,0);
      UPDATE NameTable SET Surname = 'Hushed', Nickname = 'hushed' WHERE NameID = 7;
      UPDATE EventTable SET Details = 'hushed details', Note = 'hushed note' WHERE EventID IN (8, 12);
      UPDATE PlaceTable SET Name = 'Hushed, Nevada' WHERE PlaceID = 4;
      UPDATE SourceTable SET Name = 'Hushed decree', Fields = '<Root><Fields><Field><Name>Author</Name><Value>Hushed court</Value></Field></Fields></Root>' WHERE SourceID = 2;
      UPDATE CitationTable SET CitationName = 'hushed, p. 1', Fields = '<Root><Fields><Field><Name>Page</Name><Value>hushed page</Value></Field></Fields></Root>' WHERE CitationID = 2;
      INSERT INTO URLTable VALUES (3,4,2,0,'hushed record','https://example.org/hushed');
      UPDATE MultimediaTable SET MediaFile = 'hushed' || MediaID || '.jpg', Caption = 'hushed caption', Description = 'hushed description' WHERE MediaID IN (5, 7);
      UPDATE PersonTable SET Note = 'Kind to all. {hushed aside}' WHERE PersonID = 2;
    `)
    const m = importRootsMagic(more, 'more.rmbackup', (p, f) => `${p}|${f}`)
    expect(m.people[2]).toMatchObject({ citationIds: [1, 2], privateCitationIds: [2] })
    expect(m.media[7].links).toEqual([{ type: 'event', eventId: 12 }])
    expect(JSON.stringify(m).match(/hushed/gi)!.length).toBeGreaterThan(12)
    const pub = withoutPrivate(m)
    expect(pub.people[2].citationIds).toEqual([1])
    expect(pub.citations[2]).toBeUndefined()
    expect(pub.media[7]).toBeUndefined()
    expect(pub.media[6]).toBeDefined()
    // Whatever the importer keeps from a private row, now or later, none of it is in what a pack is made from
    expect(JSON.stringify(pub)).not.toMatch(/hushed/i)
  })
  it('refuses a database that is not a RootsMagic one', async () => {
    const SQL = await initSqlJs()
    const other = new SQL.Database()
    other.exec('CREATE TABLE Notes (id INTEGER PRIMARY KEY, body TEXT)')
    expect(() => importRootsMagic(other, 'notes.db', (p, f) => `${p}|${f}`)).toThrow('not a RootsMagic database')
  })
  it('refuses a database from RootsMagic 7 or earlier, which has no table of citation links', async () => {
    const SQL = await initSqlJs()
    const seven = new SQL.Database()
    seven.exec(SCHEMA)
    seven.exec('DROP TABLE CitationLinkTable')
    expect(() => importRootsMagic(seven, 'old.rmgc', (p, f) => `${p}|${f}`)).toThrow('RootsMagic 7 or earlier')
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

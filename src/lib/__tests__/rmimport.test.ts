import { describe, expect, it } from 'vitest'
import initSqlJs from 'sql.js'
import { importRootsMagic } from '../rmimport'
import { withoutPrivate } from '../privacy'
import { DETAILS, HOUSEHOLD, SCHEMA, SHARED } from './schema'
import { factOrder, sharedFactsOf } from '../tree'
import { researchLinks } from '../external'
import { factRows } from '../facts'
import { personHasSources } from '../quality'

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
    expect(t.media[4].links).toEqual([{ type: 'place', placeId: 1, site: 'St. Mary Cemetery' }])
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

describe('what a current RootsMagic file also holds', async () => {
  const SQL = await initSqlJs()
  const db = new SQL.Database()
  db.exec(SCHEMA)
  db.exec(HOUSEHOLD)
  db.exec(SHARED)
  const t = importRootsMagic(db, 'test.rmbackup', (p, f) => `${p}|${f}`)

  it('reads who a fact is shared with, in the order and the roles RootsMagic gives', () => {
    // Ivan sharing his own census with himself says nothing, and neither does a row with no person and no name
    expect(t.events[13].shared).toEqual([
      { personId: 2, role: 'Wife' },
      { personId: 5, role: 'Daughter' },
      { name: 'Agnes Boyle', role: 'Boarder' },
    ])
    expect(sharedFactsOf(t, t.people[5]).map((s) => [s.fact.type, s.role])).toEqual([['Census', 'Daughter']])
    // The couple's marriage, witnessed by Owen, who also witnessed the private divorce
    expect(t.events[4].shared).toEqual([{ personId: 4, role: 'Witness' }])
    expect(t.people[4].sharedEventIds).toEqual([4, 8])
    expect(t.events[1].shared).toBeUndefined()
  })
  it('keeps a disproven fact out of what a person takes part in, and a private one out of a pack', () => {
    expect(t.disproven![9].shared).toEqual([{ personId: 2, role: 'Witness' }])
    expect(t.people[2].sharedEventIds).toEqual([13])
    expect(withoutPrivate(t).people[4].sharedEventIds).toEqual([4])
  })
  it('keeps a sort date only where it is not what the date gives', () => {
    expect(t.events[13].sortDate).toBeUndefined()
    expect(t.events[3].sortDate).toBeUndefined()
    // An occupation with no date, placed in 1902
    expect(t.events[14].date.year).toBeUndefined()
    expect(Math.floor(factOrder(t.events[14])!)).toBe(1902)
    expect(factOrder(t.events[13])).toBe(t.events[13].date.sort)
    // The Facts list and its "Sort date" column follow it
    expect(factRows(t, { type: 'Occupation', isHidden: () => false })[0]).toMatchObject({ date: '', sortDate: 19020000 })
  })
  it('counts a record cited for a shared fact as a record of everyone in it', () => {
    // Nell is in the tree by the census alone: it is her source, and its image is hers as well
    expect(t.people[5].citationIds).toEqual([])
    expect(personHasSources(t, t.people[5])).toBe(true)
    expect(t.media[3].personIds).toEqual(expect.arrayContaining([1, 2, 5]))
    expect(t.people[5].mediaIds).toContain(3)
    // Owen witnessed the wedding, which is not cited, and the private divorce, which is: without that, nothing is his
    expect(personHasSources(t, t.people[4])).toBe(true)
    const pub = withoutPrivate(t)
    expect(personHasSources(pub, pub.people[4])).toBe(false)
    // Without the census, the image is no longer hers
    const without = structuredClone(t)
    without.events[13].private = true
    expect(withoutPrivate(without).media[3].personIds).not.toContain(5)
  })
  it('reads the coordinates the owner gave a place', () => {
    expect(t.places[1].coords).toEqual([45.42153, -75.69719])
  })
  it('reads what the record says and the owner’s comments on a citation', () => {
    expect(t.citations[1]).toMatchObject({ text: 'Moss, Ivan, head, 31, born Ontario', comments: 'Checked against the film. {Ask Aunt Nell.}' })
    expect(t.citations[2].text).toBeUndefined()
    // A braced aside in them is private, like one in a note
    expect(withoutPrivate(t).citations[1].comments).toBe('Checked against the film.')
  })
  it('links a person to FamilySearch only by an id of the right shape, for a person', () => {
    expect(t.people[1].familySearchId).toBe('KWCJ-RN4')
    expect(t.people[2].familySearchId).toBeUndefined()
    expect(t.people[3].familySearchId).toBeUndefined()
    expect(researchLinks(t, t.people[1])[0]).toMatchObject({ name: 'FamilySearch Family Tree', url: 'https://www.familysearch.org/tree/person/details/KWCJ-RN4' })
    expect(researchLinks(t, t.people[1])[0].description).toContain('as linked in RootsMagic')
    expect(researchLinks({ ...t, program: 'Ancestry.com Family Trees' }, t.people[1])[0].description).toContain('as linked in Ancestry ')
    expect(researchLinks(t, t.people[2])[0].name).toBe('FamilySearch records')
  })
})

describe('the smaller things a RootsMagic file says', async () => {
  const SQL = await initSqlJs()
  const db = new SQL.Database()
  for (const part of [SCHEMA, HOUSEHOLD, SHARED, DETAILS]) db.exec(part)
  const t = importRootsMagic(db, 'test.rmbackup', (p, f) => `${p}|${f}`)

  it('says what kind of name an alternate name is, where the file does', () => {
    expect(t.people[2].altNames).toEqual(['Ruth Moss'])
    expect(t.people[2].altNameKinds).toEqual({ 'Ruth Moss': 'married name' })
    // "Also known as" is what every alternate name is, so it is not said twice
    expect(t.people[1].altNames).toEqual(['John Moss'])
    expect(t.people[1].altNameKinds).toBeUndefined()
    // A private name stays where private names are kept, and its kind is not kept apart from it
    expect(t.people[2].privateNames).toEqual(['Ru Lee'])
    expect(Object.keys(t.people[2].altNameKinds!)).not.toContain('Ru Lee')
  })
  it('takes a picture filed under a name as a picture of the person', () => {
    expect(t.media[7]).toMatchObject({ personIds: [2], links: [{ type: 'person', personId: 2 }] })
    expect(t.people[2].mediaIds).toEqual(expect.arrayContaining([7, 8]))
    expect(t.media[8].links).toEqual([{ type: 'person', personId: 2, privateName: true }])
  })
  it('leaves a picture that is only under a private name out of a pack', () => {
    const pub = withoutPrivate(t)
    expect(pub.media[7]).toBeDefined()
    expect(pub.media[8]).toBeUndefined()
    expect(pub.people[2].mediaIds).not.toContain(8)
    // Ivan's photo is his own as well as under Ruth's private name: it stays, and is no longer hers
    expect(t.media[1].personIds).toEqual([1, 2])
    expect(pub.media[1]).toMatchObject({ personIds: [1], links: [{ type: 'person', personId: 1 }] })
    expect(pub.people[2].mediaIds).not.toContain(1)
  })
  it('keeps the web links of a person, of a source and of a place, a place detail under its place', () => {
    expect(t.people[1].urls).toEqual([{ name: 'Ivan at the archive', url: 'https://example.org/people/ivan' }])
    expect(t.sources[1].urls).toEqual([{ name: 'The census online', url: 'https://example.org/census-1911' }])
    expect(JSON.stringify(t)).not.toContain('nowhere')
    expect(t.places[1].urls).toEqual([
      { name: '', url: 'https://example.org/ottawa' },
      { name: 'Cemetery', url: 'https://example.org/st-mary', site: 'St. Mary Cemetery' },
    ])
    expect(t.citations[1].urls).toEqual([{ name: 'Record', url: 'https://example.org/record/1' }])
    expect(JSON.stringify(t)).not.toContain('file:///')
  })
  it('leaves the web link and the picture of a place detail out of a pack when only private facts were there', () => {
    // Two burials are at the cemetery, which has a link and a photo of its gate. With one burial private both
    // stay; with both private they go, and the town's own link stays
    const marked = structuredClone(t)
    marked.events[3].private = true
    expect(withoutPrivate(marked).places[1].urls).toHaveLength(2)
    expect(withoutPrivate(marked).media[4]).toBeDefined()
    marked.events[7].private = true
    expect(withoutPrivate(marked).places[1].urls).toEqual([{ name: '', url: 'https://example.org/ottawa' }])
    expect(withoutPrivate(marked).media[4]).toBeUndefined()
  })
  it('links a picture to a person once, however many of their names it is filed under', async () => {
    const more = new (await initSqlJs()).Database()
    for (const part of [SCHEMA, HOUSEHOLD, SHARED, DETAILS]) more.exec(part)
    // Ruth's married-name picture is also under her private name, and Ivan's own photo is under his other name
    more.exec('INSERT INTO MediaLinkTable VALUES (10,7,7,7,0),(11,1,7,8,0)')
    const again = importRootsMagic(more, 'test.rmbackup', (p, f) => `${p}|${f}`)
    expect(again.media[7].links).toEqual([{ type: 'person', personId: 2 }])
    expect(again.media[1].links.filter((l) => l.type === 'person' && l.personId === 1)).toEqual([{ type: 'person', personId: 1 }])
    // Under a public name as well, it is not there for the private one
    expect(withoutPrivate(again).media[7]).toBeDefined()
  })
  it('says which RootsMagic wrote the file', () => {
    expect(t.rootsMagic).toBe(12)
    expect(t.rootPersonId).toBe(3)
  })
})

import { describe, expect, it } from 'vitest'
import initSqlJs from 'sql.js'
import { importRootsMagic } from '../rmimport'

// Minimal subset of the RootsMagic 8+ schema. Real files declare many columns
// COLLATE RMNOCASE; sql.js cannot even create those, so the importer must never
// rely on text comparisons. These fixtures use plain columns.
const SCHEMA = `
CREATE TABLE PersonTable (PersonID INTEGER PRIMARY KEY, Sex INTEGER, Living INTEGER, Note TEXT);
CREATE TABLE NameTable (NameID INTEGER PRIMARY KEY, OwnerID INTEGER, Surname TEXT, Given TEXT, Prefix TEXT, Suffix TEXT, Nickname TEXT, IsPrimary INTEGER);
CREATE TABLE FamilyTable (FamilyID INTEGER PRIMARY KEY, FatherID INTEGER, MotherID INTEGER);
CREATE TABLE ChildTable (RecID INTEGER PRIMARY KEY, ChildID INTEGER, FamilyID INTEGER, ChildOrder INTEGER);
CREATE TABLE PlaceTable (PlaceID INTEGER PRIMARY KEY, PlaceType INTEGER, Name TEXT, MasterID INTEGER);
CREATE TABLE FactTypeTable (FactTypeID INTEGER PRIMARY KEY, Name TEXT);
CREATE TABLE EventTable (EventID INTEGER PRIMARY KEY, EventType INTEGER, OwnerType INTEGER, OwnerID INTEGER, PlaceID INTEGER, SiteID INTEGER, Date TEXT, IsPrimary INTEGER, Details TEXT, Note TEXT);
CREATE TABLE SourceTable (SourceID INTEGER PRIMARY KEY, Name TEXT, Fields BLOB);
CREATE TABLE CitationTable (CitationID INTEGER PRIMARY KEY, SourceID INTEGER, CitationName TEXT, Fields BLOB);
CREATE TABLE CitationLinkTable (LinkID INTEGER PRIMARY KEY, CitationID INTEGER, OwnerType INTEGER, OwnerID INTEGER);
CREATE TABLE URLTable (LinkID INTEGER PRIMARY KEY, OwnerType INTEGER, OwnerID INTEGER, LinkType INTEGER, Name TEXT, URL TEXT);
CREATE TABLE MultimediaTable (MediaID INTEGER PRIMARY KEY, MediaPath TEXT, MediaFile TEXT, Caption TEXT, Date TEXT, Description TEXT);
CREATE TABLE MediaLinkTable (LinkID INTEGER PRIMARY KEY, MediaID INTEGER, OwnerType INTEGER, OwnerID INTEGER, IsPrimary INTEGER);
CREATE TABLE ConfigTable (RecID INTEGER PRIMARY KEY, RecType INTEGER, DataRec BLOB);

INSERT INTO PersonTable VALUES (1,0,0,''),(2,1,0,'Loved &amp; remembered'),(3,1,1,'');
INSERT INTO NameTable VALUES (1,1,'Moss','Ivan','','Jr.','',1),(2,2,'Lee','Ruth','','','Ruthie',1),(3,2,'Moss','Ruth','','','',0),(4,3,'Moss','Tess','','','',1);
INSERT INTO FamilyTable VALUES (1,1,2);
INSERT INTO ChildTable VALUES (1,3,1,0);
INSERT INTO PlaceTable VALUES (1,0,'Ottawa, Carleton, Ontario, Canada,',0),(2,1,'St. Mary Cemetery',1);
INSERT INTO FactTypeTable VALUES (1,'Birth'),(2,'Death'),(3,'Marriage'),(4,'Burial');
INSERT INTO EventTable VALUES
  (1,1,0,1,1,0,'D.+18800214..+00000000..',1,'',''),
  (2,2,0,1,0,0,'D.+19400000.A+00000000..',1,'',''),
  (3,4,0,1,1,2,'.',1,'',''),
  (4,3,1,1,1,0,'T3 Mai 1905',1,'Religion: Roman Catholic',''),
  (5,1,0,3,0,0,'D.+19100000..+00000000..',1,'','');
INSERT INTO SourceTable VALUES (1,'1911 Census of Canada','<Root><Fields><Field><Name>Author</Name><Value>Library &amp; Archives</Value></Field></Fields></Root>');
INSERT INTO CitationTable VALUES (1,1,'Ottawa, p. 4','<Root><Fields><Field><Name>Page</Name><Value>District 12, p. 4</Value></Field></Fields></Root>');
INSERT INTO CitationLinkTable VALUES (1,1,2,1),(2,1,7,3);
INSERT INTO URLTable VALUES (1,4,1,0,'Record','https://example.org/record/1'),(2,4,1,0,'Bad','javascript:alert(1)');
INSERT INTO MultimediaTable VALUES (1,'?\\Users\\x\\media','ivan.jpg','Ivan, 1920','',''),(2,'?\\Users\\x\\media','letter.html','','','');
INSERT INTO MediaLinkTable VALUES (1,1,0,1,1),(2,2,1,1,0);
INSERT INTO ConfigTable VALUES (1,1,'<Root><RootPerson>3</RootPerson></Root>');
`

describe('importRootsMagic', async () => {
  const SQL = await initSqlJs()
  const db = new SQL.Database()
  db.exec(SCHEMA)
  const t = importRootsMagic(db, 'test.rmbackup', (p, f) => `${p}|${f}`)

  it('builds people with primary and alternate names', () => {
    expect(t.people[1].fullName).toBe('Ivan Moss Jr.')
    expect(t.people[2]).toMatchObject({ fullName: 'Ruth Lee', nickname: 'Ruthie', altNames: ['Ruth Moss'], note: 'Loved & remembered', sex: 'F' })
    expect(t.people[3].living).toBe(true)
    expect(t.rootPersonId).toBe(3)
  })
  it('links families and vital events', () => {
    expect(t.families[1]).toMatchObject({ fatherId: 1, motherId: 2, childIds: [3] })
    expect(t.people[3].parentFamilyIds).toEqual([1])
    expect(t.events[t.people[1].birthEventId!].date.display).toBe('14 Feb 1880')
    expect(t.events[t.people[1].deathEventId!].date.modifier).toBe('about')
    expect(t.events[3].site).toBe('St. Mary Cemetery')
    expect(t.families[1].eventIds).toEqual([4])
    expect(t.events[4].date).toMatchObject({ year: 1905, month: 5, lang: 'fr' })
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
    expect(t.media[1]).toMatchObject({ blobKey: '?\\Users\\x\\media|ivan.jpg', kind: 'image', personIds: [1] })
    expect(t.media[2]).toMatchObject({ kind: 'document', personIds: [1, 2] })
  })
})

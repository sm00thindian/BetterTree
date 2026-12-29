// Minimal subset of the RootsMagic 8+ schema. Real files declare many columns
// COLLATE RMNOCASE; sql.js cannot even create those, so the importer must never
// rely on text comparisons. These fixtures use plain columns.
export const SCHEMA = `
CREATE TABLE PersonTable (PersonID INTEGER PRIMARY KEY, Sex INTEGER, Living INTEGER, Note TEXT);
CREATE TABLE NameTable (NameID INTEGER PRIMARY KEY, OwnerID INTEGER, Surname TEXT, Given TEXT, Prefix TEXT, Suffix TEXT, Nickname TEXT, IsPrimary INTEGER);
CREATE TABLE FamilyTable (FamilyID INTEGER PRIMARY KEY, FatherID INTEGER, MotherID INTEGER);
CREATE TABLE ChildTable (RecID INTEGER PRIMARY KEY, ChildID INTEGER, FamilyID INTEGER, RelFather INTEGER, RelMother INTEGER, ChildOrder INTEGER);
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
INSERT INTO ChildTable VALUES (1,3,1,0,0,0);
INSERT INTO PlaceTable VALUES (1,0,'Ottawa, Carleton, Ontario, Canada,',0),(2,2,'St. Mary Cemetery',1);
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
INSERT INTO MultimediaTable VALUES (1,'?\\Users\\x\\media','ivan.jpg','Ivan, 1920','',''),(2,'?\\Users\\x\\media','letter.html','','',''),(3,'?\\Users\\x\\media','4661230_01009.jpg','','','');
INSERT INTO MediaLinkTable VALUES (3,3,4,1,0),(1,1,0,1,1),(2,2,1,1,0);
INSERT INTO ConfigTable VALUES (1,1,'<Root><RootPerson>3</RootPerson></Root>');
`

// Rows only the importer's own test loads on top of SCHEMA: a stepfather and an adopted child, a temple,
// a burial with only its cemetery filled in, and a picture filed under the cemetery. Then the columns SCHEMA
// leaves out, as a file from an older RootsMagic would: a private fact and name, and facts with a proof mark.
export const HOUSEHOLD = `
INSERT INTO PersonTable VALUES (4,0,0,''),(5,1,0,'');
INSERT INTO NameTable VALUES (5,4,'Hale','Owen','','','',1),(6,5,'Moss','Nell','','','',1);
INSERT INTO FamilyTable VALUES (2,4,2);
INSERT INTO ChildTable VALUES (2,3,2,2,0,0),(3,5,1,1,1,1);
INSERT INTO PlaceTable VALUES (3,1,'OTTAW - Ottawa Ontario',0);
INSERT INTO FactTypeTable VALUES (5,'Endowment (LDS)');
INSERT INTO EventTable VALUES (6,5,0,1,3,0,'D.+19500000..+00000000..',0,'',''),(7,4,0,2,0,2,'.',1,'','');
INSERT INTO MultimediaTable VALUES (4,'?\\Users\\x\\media','stone.jpg','','','');
INSERT INTO MediaLinkTable VALUES (4,4,14,2,0);

ALTER TABLE EventTable ADD COLUMN IsPrivate INTEGER DEFAULT 0;
ALTER TABLE EventTable ADD COLUMN Proof INTEGER DEFAULT 0;
ALTER TABLE NameTable ADD COLUMN IsPrivate INTEGER DEFAULT 0;
INSERT INTO FactTypeTable VALUES (6,'Divorce'),(7,'Residence');
INSERT INTO NameTable VALUES (7,2,'Lee','Ru','','','',0,1);
-- 8: a private fact with a private aside in its note. 9: a second, disproven birth for Ivan, cited and pictured.
-- 10 and 11: a disputed and a proven residence.
INSERT INTO EventTable VALUES
  (8,6,0,2,1,0,'D.+19200000..+00000000..',0,'','Granted. {Not to be repeated.} Filed in Ottawa.',1,0),
  (9,1,0,1,1,0,'D.+18790214..+00000000..',1,'','',0,2),
  (10,7,0,1,1,0,'D.+19000000..+00000000..',0,'','',0,3),
  (11,7,0,1,1,0,'D.+19010000..+00000000..',0,'','',0,1);
INSERT INTO SourceTable VALUES (2,'Divorce decree','');
INSERT INTO CitationTable VALUES (2,2,'Decree, p. 1','');
INSERT INTO CitationLinkTable VALUES (3,2,2,8),(4,1,2,9);
INSERT INTO MultimediaTable VALUES (5,'?\\Users\\x\\media','decree.jpg','','',''),(6,'?\\Users\\x\\media','wrongbirth.jpg','','','');
INSERT INTO MediaLinkTable VALUES (5,5,2,8,0),(6,6,2,9,0);
`

// On top of SCHEMA and HOUSEHOLD, what a current RootsMagic file also holds: shared facts and their roles, sort
// dates, coordinates on a place, a citation's research note and comments, and FamilySearch links.
// Event 13 is the household's 1911 census, on Ivan and shared with Ruth, Nell and a boarder who is not in the tree.
// Event 14 is an occupation with no date, which RootsMagic was told to sort in 1902. The census is cited to
// citation 1, which has a record image.
export const SHARED = `
ALTER TABLE EventTable ADD COLUMN SortDate BIGINT;
ALTER TABLE PlaceTable ADD COLUMN Latitude INTEGER DEFAULT 0;
ALTER TABLE PlaceTable ADD COLUMN Longitude INTEGER DEFAULT 0;
ALTER TABLE CitationTable ADD COLUMN ActualText TEXT;
ALTER TABLE CitationTable ADD COLUMN Comments TEXT;
CREATE TABLE RoleTable (RoleID INTEGER PRIMARY KEY, RoleName TEXT, EventType INTEGER);
CREATE TABLE WitnessTable (WitnessID INTEGER PRIMARY KEY, EventID INTEGER, PersonID INTEGER, WitnessOrder INTEGER, Role INTEGER, Given TEXT, Surname TEXT, Prefix TEXT, Suffix TEXT);
CREATE TABLE FamilySearchTable (LinkID INTEGER PRIMARY KEY, LinkType INTEGER, rmID INTEGER, fsID TEXT);

INSERT INTO FactTypeTable VALUES (8,'Census'),(9,'Occupation');
INSERT INTO EventTable (EventID,EventType,OwnerType,OwnerID,PlaceID,SiteID,Date,IsPrimary,Details,Note,SortDate) VALUES
  (13,8,0,1,1,0,'D.+19110000..+00000000..',0,'','',6705296895201247244),
  (14,9,0,1,0,0,'.',0,'Stonemason','',6700230345620455436);
UPDATE EventTable SET SortDate = 9223372036854775807 WHERE EventID = 3;
INSERT INTO RoleTable VALUES (1,'Witness',3),(2,'Wife',8),(3,'Daughter',8),(4,'Boarder',8);
INSERT INTO WitnessTable VALUES
  (1,13,5,2,3,'','','',''),
  (2,13,2,1,2,'','','',''),
  (3,13,0,3,4,'Agnes','Boyle','',''),
  (4,13,1,4,1,'','','',''),
  (5,4,4,1,1,'','','',''),
  (6,8,4,1,1,'','','',''),
  (7,9,2,1,1,'','','',''),
  (8,13,0,5,4,'','','','');
UPDATE PlaceTable SET Latitude = 454215300, Longitude = -756971900 WHERE PlaceID = 1;
INSERT INTO CitationLinkTable VALUES (6,1,2,13);
UPDATE CitationTable SET ActualText = 'Moss, Ivan, head, 31, born Ontario', Comments = 'Checked against the film. {Ask Aunt Nell.}' WHERE CitationID = 1;
INSERT INTO FamilySearchTable VALUES (1,0,1,'kwcj-rn4'),(2,0,2,'not an id'),(3,4,3,'KWCJ-RN5');
`

// On top of the three above: the kind of each alternate name, pictures filed under a name (the married name, and
// the private one), web links on a person, a source, a place and a place detail, and the RootsMagic that wrote the file.
export const DETAILS = `
ALTER TABLE NameTable ADD COLUMN NameType INTEGER DEFAULT 0;
UPDATE NameTable SET NameType = 5 WHERE NameID = 3;
UPDATE NameTable SET NameType = 6 WHERE NameID = 7;
INSERT INTO NameTable VALUES (8,1,'Moss','John','','','',0,0,1);
INSERT INTO MultimediaTable VALUES (7,'?\\Users\\x\\media','ruthmoss.jpg','','',''),(8,'?\\Users\\x\\media','ru.jpg','','','');
INSERT INTO MediaLinkTable VALUES (7,7,7,3,0),(8,8,7,7,0),(9,1,7,7,0);
INSERT INTO URLTable VALUES
  (3,0,1,0,'Ivan at the archive','https://example.org/people/ivan'),
  (4,5,1,0,'','https://example.org/ottawa'),
  (5,5,2,0,'Cemetery','https://example.org/st-mary'),
  (6,0,1,0,'Bad','file:///etc/passwd'),
  (7,3,1,0,'The census online','https://example.org/census-1911'),
  (8,3,99,0,'No such source','https://example.org/nowhere');
UPDATE ConfigTable SET DataRec = '<Root><Version>12000</Version><RootPerson>3</RootPerson></Root>' WHERE RecID = 1;
`

import { describe, expect, it } from 'vitest'
import { decodeGedcom, importGedcom, isGedcom, mediaFinder, parseGedcomDate } from '../gedcom'
import { reparseDates } from '../rmdate'
import { privateCounts, withoutPrivate } from '../privacy'
import { isLikelyLiving } from '../tree'
import { THIS_YEAR } from '../now'

// Every name here is made up
const file = (...lines: string[]) => ['0 HEAD', '1 SOUR X', '2 NAME Example Tree Maker', ...lines, '0 TRLR'].join('\n')
const read = (...lines: string[]) => importGedcom(file(...lines), 'x.ged')

describe('GEDCOM dates', () => {
  it.each([
    ['4 MAR 1921', '4 Mar 1921', 'exact'],
    ['Jul 4, 1850', '4 Jul 1850', 'exact'],
    ['ABT 1850', 'abt. 1850', 'about'],
    ['Abt. June 1850', 'abt. Jun 1850', 'about'],
    ['BEF 1806', 'before 1806', 'before'],
    ['BET 1846 AND 1859', '1846–1859', 'between'],
    ['Between 1846-1859', '1846–1859', 'between'],
    ['1915-1918', '1915–1918', 'between'],
    ['BET ABT 1846 AND 1859', 'abt. 1846–1859', 'between'],
    ['FROM 1900 TO ABT 1910', 'from 1900 to 1910', 'from'],
    ['FROM 1900 TO MAR 1910', 'from 1900 to Mar 1910', 'from'],
    ['@#DJULIAN@ 10 FEB 1750/51', '10 Feb 1750/51', 'exact'],
    ['INT 1850 (the year of the fire)', 'abt. 1850', 'about'],
    ['3/26/1791', '26 Mar 1791', 'exact'],
    ['26-3-1791', '26 Mar 1791', 'exact'],
  ])('reads %s', (raw, display, modifier) => {
    const d = parseGedcomDate(raw)
    expect(d).toMatchObject({ display, modifier })
  })
  it('counts a double date by its later year, and one before Christ as such', () => {
    expect(parseGedcomDate('10 FEB 1750/51').year).toBe(1751)
    expect(parseGedcomDate('144 B.C.').year).toBe(-144)
  })
  it('keeps as text what it cannot be sure of', () => {
    for (const raw of ['3/4/1791', '@#DHEBREW@ 2 TVT 5758', '(Easter)', '30 or so']) {
      const d = parseGedcomDate(raw)
      expect([d.modifier, d.year]).toEqual(['text', undefined])
    }
    expect(parseGedcomDate('@#DHEBREW@ 2 TVT 5758').display).toBe('2 TVT 5758')
  })
  it('gives the same dates when a stored tree is read again', () => {
    const t = read('0 @I1@ INDI', '1 NAME A /B/', '1 BIRT', '2 DATE BET 1846 AND 1859', '1 DEAT', '2 DATE 3/4/1891')
    const before = JSON.stringify(t.events)
    delete t.dateRules
    reparseDates(t)
    expect(JSON.stringify(t.events)).toBe(before)
  })
})

describe('importGedcom', () => {
  it('reads people, names, facts, places and families', () => {
    const t = read(
      '0 @I1@ INDI', '1 NAME Ann Mary /Fenwick/ Jr.', '2 NICK Annie', '1 NAME Ann /Corwin/', '2 TYPE married', '1 SEX F', '1 FAMS @F1@',
      '1 BIRT', '2 DATE 1850', '2 PLAC Bath, Somerset, England', '3 MAP', '4 LATI N51.38', '4 LONG W2.36',
      '1 BIRT', '2 DATE 1851',
      '1 DEAT Y', '1 OCCU Lace', '2 CONC maker', '1 EVEN', '2 TYPE Arrival', '1 NOTE @N1@',
      '0 @I2@ INDI', '1 NAME Abel /Corwin/', '1 SEX M', '1 FAMC @F1@', '2 PEDI adopted',
      '0 @F1@ FAM', '1 WIFE @I1@', '1 CHIL @I2@', '1 MARR', '2 TYPE Civil',
      '0 @N1@ NOTE First line', '1 CONT second line',
    )
    const ann = t.people[1]
    expect(ann).toMatchObject({ given: 'Ann Mary', surname: 'Fenwick', suffix: 'Jr.', nickname: 'Annie', sex: 'F', altNames: ['Ann Corwin'], altNameKinds: { 'Ann Corwin': 'married name' }, note: 'First line\nsecond line' })
    // The first birth is the preferred one
    expect(t.events[ann.birthEventId!].date.year).toBe(1850)
    expect(ann.deathEventId).toBeDefined()
    const facts = ann.eventIds.map((id) => t.events[id])
    expect(facts.map((e) => e.type)).toEqual(['Birth', 'Birth', 'Death', 'Occupation', 'Arrival'])
    expect(facts[3].details).toBe('Lacemaker')
    expect(facts[2].details).toBe('')
    expect(t.places[facts[0].placeId!]).toMatchObject({ name: 'Bath, Somerset, England', coords: [51.38, -2.36] })
    expect(t.families[1]).toMatchObject({ fatherId: undefined, motherId: 1, childIds: [2], ties: { 2: { father: 'adopted', mother: 'adopted' } } })
    expect(t.events[t.families[1].eventIds[0]]).toMatchObject({ type: 'Marriage', details: 'Civil' })
    expect(t).toMatchObject({ rootPersonId: 1, program: 'Example Tree Maker' })
  })

  it('makes one citation of a record cited for several facts, with its words and links', () => {
    const cite = ['2 SOUR @S1@', '3 PAGE Sheet 4', '3 DATA', '4 TEXT Ann, lacemaker', '4 WWW https://example.org/r/1', '4 WWW javascript:alert(1)']
    const t = read('0 @I1@ INDI', '1 NAME Ann /Fenwick/', '1 BIRT', ...cite, '1 RESI', ...cite, '0 @S1@ SOUR', '1 TITL 1881 England Census', '1 AUTH Somebody')
    expect(Object.values(t.citations)).toHaveLength(1)
    expect(Object.values(t.citations)[0]).toMatchObject({ page: 'Sheet 4', text: 'Ann, lacemaker', urls: [{ name: '', url: 'https://example.org/r/1' }] })
    expect(Object.values(t.sources)[0]).toMatchObject({ name: '1881 England Census', author: 'Somebody' })
    for (const e of Object.values(t.events)) expect(e.citationIds).toHaveLength(1)
  })

  it('keeps long record numbers, such as a person’s id at Ancestry, out of the tree, and numbers the next export alike', () => {
    const lines = ['0 @I372514893021@ INDI', '1 NAME Ann /Fenwick/', '1 BIRT', '2 DATE 1850']
    const [a, b] = [read(...lines), read('0 @I372514893999@ INDI', '1 NAME New /Person/', ...lines)]
    expect(JSON.stringify(a)).not.toContain('372514893021')
    const id = a.rootPersonId!
    expect(b.people[id].given).toBe('Ann')
    expect(b.people[id].eventIds).toEqual(a.people[id].eventIds)
  })

  it('takes someone who may be alive to be, by their relatives when they have no dates', () => {
    const t = read(
      '0 @I1@ INDI', '1 NAME Old /Fenwick/', '1 BIRT', '2 DATE 1850',
      '0 @I2@ INDI', '1 NAME Undated /Fenwick/',
      '0 @I3@ INDI', '1 NAME Young /Fenwick/', '1 BIRT', `2 DATE ${THIS_YEAR - 30}`,
      '0 @I4@ INDI', '1 NAME Parent /Fenwick/',
      '0 @I5@ INDI', '1 NAME Late /Fenwick/', '1 BURI',
      '0 @I6@ INDI', '1 NAME Hundred /Fenwick/', '1 BIRT', `2 DATE ${THIS_YEAR - 101}`,
      '0 @F1@ FAM', '1 HUSB @I1@', '1 CHIL @I2@', '0 @F2@ FAM', '1 HUSB @I4@', '1 WIFE @I5@', '1 CHIL @I3@',
    )
    expect([1, 2, 3, 4, 5, 6].map((id) => isLikelyLiving(t, t.people[id]))).toEqual([false, false, true, true, false, true])
  })

  it('takes someone with no birth date to be alive by a recent fact, and by the later end of a range', () => {
    const t = read(
      '0 @I1@ INDI', '1 NAME Ann /Fenwick/', '0 @I2@ INDI', '1 NAME Abel /Corwin/', '0 @F1@ FAM', '1 HUSB @I2@', '1 WIFE @I1@', '1 MARR', `2 DATE ${THIS_YEAR - 30}`,
      '0 @I3@ INDI', '1 NAME Ruth /Lee/', '1 BIRT', `2 DATE BET ${THIS_YEAR - 120} AND ${THIS_YEAR - 101}`,
      '0 @I4@ INDI', '1 NAME Old /Lee/', '1 RESI', '2 DATE 1850',
    )
    expect([1, 2, 3, 4].map((id) => isLikelyLiving(t, t.people[id]))).toEqual([true, true, true, false])
  })

  it('leaves the numbers of the other facts alone when one is added', () => {
    const death = ['1 DEAT', '2 DATE 3/4/1891']
    const [a, b] = [read('0 @I1@ INDI', ...death), read('0 @I1@ INDI', '1 RESI', '2 DATE 1880', ...death, ...death)]
    expect(b.people[1].deathEventId).toBe(a.people[1].deathEventId)
    expect(new Set(b.people[1].eventIds).size).toBe(3)
  })

  it('keeps a line break some programs leave inside a note, and passes over what it does not know', () => {
    const t = read('0 @I1@ INDI', '1 NAME Ann /Fenwick/', '1 NOTE one', 'two', '12 graves here', '2 of them his', '1 _XYZ 5', '9 DATE 1850')
    expect(t.people[1].note).toBe('one\ntwo\n12 graves here\n2 of them his')
  })

  it('refuses a file that is something else', () => {
    expect(() => importGedcom('hello', 'x.ged')).toThrow('not a GEDCOM')
  })

  it('shows a picture only when it came with the file, and on who it is of', () => {
    const lines = ['0 @I1@ INDI', '1 NAME Ann /Fenwick/', '1 OBJE @O1@', '1 OBJE', '2 FILE C:\\pics\\ann.jpg', '2 _PRIM Y', '0 @O1@ OBJE', '1 FILE https://example.org/gone.jpg', '0 @O2@ OBJE', '1 FILE other.jpg']
    expect(Object.keys(read(...lines).media)).toHaveLength(0)
    const t = importGedcom(file(...lines), 'x.zip', mediaFinder(['media/ann.jpg', 'media/other.jpg']))
    expect(Object.values(t.media)).toHaveLength(1)
    expect(Object.values(t.media)[0]).toMatchObject({ file: 'ann.jpg', blobKey: 'media/ann.jpg', kind: 'image', personIds: [1] })
  })

  it('reads an adoption written only as a fact, by the one who adopted', () => {
    const t = read(
      '0 @I1@ INDI', '1 NAME A /B/', '0 @I2@ INDI', '1 NAME C /D/', '0 @I3@ INDI', '1 NAME E /B/', '1 ADOP', '2 FAMC @F1@', '3 ADOP HUSB', '1 FAMC @F1@',
      '0 @I4@ INDI', '1 NAME F /B/', '1 ADOP', '2 FAMC @F1@', '1 FAMC @F1@', '0 @F1@ FAM', '1 HUSB @I1@', '1 WIFE @I2@', '1 CHIL @I3@', '1 CHIL @I4@',
    )
    expect(t.families[1].ties).toEqual({ 3: { father: 'adopted', mother: undefined }, 4: { father: 'adopted', mother: 'adopted' } })
  })

  it('keeps the facts of a person marked confidential out of what is shared', () => {
    const t = read('0 @I1@ INDI', '1 NAME A /B/', '1 RESN confidential', '1 BIRT', '2 DATE 1990', '0 @I2@ INDI', '1 NAME C /D/', '1 BIRT', '2 DATE 1890')
    expect(Object.values(withoutPrivate(t).events).map((e) => e.ownerId)).toEqual([2])
  })

  it('reads a date given only as a phrase, and an address given only in parts', () => {
    const t = read('0 @I1@ INDI', '1 NAME A /B/', '1 RESI', '2 DATE', '3 PHRASE Harvest 1791', '2 ADDR', '3 ADR1 12 Mill Lane', '3 CITY Bath')
    expect(Object.values(t.events)[0]).toMatchObject({ date: { display: 'Harvest 1791', year: 1791 }, site: '12 Mill Lane, Bath' })
  })

  it('numbers a picture alike when the next export is zipped under another name', () => {
    const ids = ['one', 'two'].map((folder) => Object.keys(importGedcom(file('0 @I1@ INDI', '1 NAME A /B/', '1 OBJE', '2 FILE C:\\p\\a.jpg'), 'x.zip', mediaFinder([`${folder}/a.jpg`])).media))
    expect(ids[0]).toHaveLength(1)
    expect(ids[1]).toEqual(ids[0])
  })

  it('keeps a picture filed with a source', () => {
    const t = importGedcom(file('0 @I1@ INDI', '1 NAME Ann /Fenwick/', '1 BIRT', '2 SOUR @S1@', '0 @S1@ SOUR', '1 TITL Parish book', '1 OBJE', '2 FILE book.jpg'), 'x.zip', mediaFinder(['book.jpg']))
    expect(Object.values(t.media)).toMatchObject([{ file: 'book.jpg', personIds: [], links: [{ type: 'source', sourceId: 1 }] }])
  })
})

describe('someone marked confidential as a whole', () => {
  const t = importGedcom(
    file(
      '0 @I1@ INDI', '1 NAME Secret /Fenwick/', '1 RESN confidential', '1 SEX F', '1 NOTE hush', '1 BIRT', '2 DATE 1890', '2 PLAC Hidden Town', '1 SOUR @S1@', '1 OBJE', '2 FILE secret.jpg', '1 OBJE @O1@', '1 FAMS @F1@',
      '0 @I2@ INDI', '1 NAME Open /Corwin/', '1 BIRT', '2 DATE 1888', '1 OBJE @O1@',
      '0 @F1@ FAM', '1 HUSB @I2@', '1 WIFE @I1@', '0 @S1@ SOUR', '1 TITL Secret papers', '0 @O1@ OBJE', '1 FILE both.jpg',
    ),
    'x.zip',
    mediaFinder(['secret.jpg', 'both.jpg']),
  )
  it('is told to the owner, who sees them', () => {
    expect(privateCounts(t)).toMatchObject({ people: 1, facts: 1 })
    expect(t.people[1].fullName).toBe('Secret Fenwick')
  })
  it('keeps only their place in a shared tree', () => {
    const shared = withoutPrivate(t)
    expect(shared.people[1]).toMatchObject({ fullName: '(private)', surname: '', note: '', sex: 'F', spouseFamilyIds: [1], eventIds: [], mediaIds: [], citationIds: [] })
    expect(JSON.stringify(shared)).not.toMatch(/Secret|hush|Hidden|secret\.jpg|1890/)
    // A picture they share with someone else stays with that person only
    expect(Object.values(shared.media)).toMatchObject([{ file: 'both.jpg', personIds: [2], links: [{ type: 'person', personId: 2 }] }])
    expect(shared.families[1]).toMatchObject({ fatherId: 2, motherId: 1 })
  })
})

describe('markLiving', () => {
  it('judges relatives with no dated birth by their other facts, across generations, and quickly', () => {
    const t = read(
      '0 @I1@ INDI', '1 NAME A /B/', '1 RESI', `2 DATE ${THIS_YEAR - 20}`, '0 @I2@ INDI', '1 NAME C /B/', '0 @I3@ INDI', '1 NAME D /B/', '1 FUNE', '0 @I4@ INDI', '1 NAME E /F/',
      '0 @I5@ INDI', '1 NAME G /B/', '1 EVEN', '2 TYPE Death of father', '2 DATE 1990',
      '0 @F1@ FAM', '1 HUSB @I1@', '1 CHIL @I2@', '1 CHIL @I3@', '1 CHIL @I5@',
    )
    expect([1, 2, 4, 5].map((id) => t.people[id].living)).toEqual([true, true, false, true])
    // A line of 10,000 with no dates at all
    const n = 10_000
    const lines = Array.from({ length: n }, (_, i) => [`0 @I${i + 1}@ INDI`, `0 @F${i + 1}@ FAM`, `1 HUSB @I${i + 1}@`, ...(i + 2 <= n ? [`1 CHIL @I${i + 2}@`] : [])]).flat()
    const start = performance.now()
    expect(Object.values(read(...lines).people).some((p) => p.living)).toBe(false)
    expect(performance.now() - start).toBeLessThan(4000)
  })
})

describe('mediaFinder', () => {
  it('goes by the end of the path, and by the name only when one file has it', () => {
    const find = mediaFinder(['a/x.jpg', 'b/x.jpg', 'b/Y.jpg'])
    expect(find('C:\\photos\\b\\x.jpg')).toBe('b/x.jpg')
    expect(find('C:\\photos\\x.jpg')).toBeUndefined()
    expect(find('/home/me/y.jpg')).toBe('b/Y.jpg')
  })
  it('reads a path written as a web address, and an accent spelled either way', () => {
    const find = mediaFinder(['media/my photo.jpg', 'media/zoe\u0308.jpg', 'media/100% wool.jpg'])
    expect(find('media/my%20photo.jpg')).toBe('media/my photo.jpg')
    expect(find('media/zo\u00eb.jpg')).toBe('media/zoe\u0308.jpg')
    expect(find('media/100% wool.jpg')).toBe('media/100% wool.jpg')
    expect(find('media/50% silk.jpg')).toBeUndefined()
  })
})

describe('decodeGedcom', () => {
  it('reads UTF-8, UTF-16 and Windows files, and says so when it cannot', () => {
    expect(isGedcom(new TextEncoder().encode('\uFEFF0 HEAD\n'))).toBe(true)
    expect(isGedcom(new TextEncoder().encode('SQLite format 3'))).toBe(false)
    const utf16 = new Uint8Array([0xff, 0xfe, ...[...'0 HEAD\nZoë'].flatMap((c) => [c.charCodeAt(0), 0])])
    expect(isGedcom(utf16)).toBe(true)
    expect(decodeGedcom(utf16)).toContain('Zoë')
    expect(decodeGedcom(new Uint8Array([0x5a, 0x6f, 0xeb]))).toBe('Zoë')
    expect(() => decodeGedcom(new Uint8Array([...new TextEncoder().encode('0 HEAD\n1 CHAR ANSEL\n1 NOTE '), 0xe8, 0x65]))).toThrow('choose UTF-8')
  })
  it('knows a GEDCOM whose first bytes end inside a letter, and reads UTF-8 with a damaged one', () => {
    const encode = (s: string) => new TextEncoder().encode(s)
    for (const pad of ['', 'x']) expect(isGedcom(encode(`\uFEFF0 HEAD\n1 SOUR ${pad}${'é'.repeat(40)}`))).toBe(true)
    expect(decodeGedcom(new Uint8Array([...encode('0 HEAD\n1 NOTE Zoë René'), 0xc3, 0x0a]))).toContain('Zoë René')
  })
})

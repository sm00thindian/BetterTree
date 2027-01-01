import { describe, expect, it } from 'vitest'
import { TreeBuilder, yearDate } from './fixtures'
import { describedAs, evidenceText, groupShares, heritageConnections, INDIGENOUS, indigenousLand, NATION_NOT_NAMED, nationRecordsOf, personGroups, personRecordEvidence, recordedHeritage, recordEvidence } from '../heritage'
import { indigenousRecordNations, nationSites, readRecordTitle } from '../nations'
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

function cite(b: TreeBuilder, personId: number, sourceName: string, page?: string) {
  const sid = Object.keys(b.t.sources).length + 1
  const cid = Object.keys(b.t.citations).length + 1
  b.t.sources[sid] = { id: sid, name: sourceName, citationIds: [cid] }
  b.t.citations[cid] = { id: cid, sourceId: sid, page, urls: [] }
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

  it.each([
    ['Armstrong Roll of Choctaws, 1831', ['Choctaw']],
    ['Cooper Roll of Choctaws, 1855', ['Choctaw']],
    ['Choctaw by Blood enrollment cards', ['Choctaw']],
    ['Chickasaw by Blood, Final Rolls', ['Chickasaw']],
    ['Final Roll of Creeks by Blood', ['Creek']],
    ['1818 Chickasaw Roll', ['Chickasaw']],
    ['Mississippi Choctaw Identified Rolls', ['Choctaw']],
    ['Choctaw Emigration Rolls, 1831-1857', ['Choctaw']],
    ['Chickasaw Muster Rolls, 1837-1839', ['Chickasaw']],
    ['Choctaw Removal Records', ['Choctaw']],
    ['1885 Choctaw Nation Census', ['Choctaw']],
    ['Chickasaw Nation Census, 1890', ['Chickasaw']],
    ['Cherokee Nation, Tahlequah District, 1880 Census', ['Cherokee']],
    ['Census of the Osage Tribe, 1878', ['Osage']],
    ['Seminole Nation Roll, 1897', ['Seminole']],
    ['Creek Nation, Old Settler Roll', ['Creek']],
    ['Roll of the Muscogee (Creek) Nation', ['Muscogee', 'Creek']],
    ['Annuity Roll of the Miami Indians', ['Miami']],
    ['Sac and Fox Nation Annuity Roll', ['Sac', 'Fox']],
    ['Cherokee Nation Drennen Roll, 1851', ['Cherokee']],
    ['Menominee Tribe enrollment records', ['Menominee']],
    ['Henderson Roll, 1835', []],
    ['Commission to the Five Civilized Tribes, Enrollment Jackets', []],
    ['Index to the Final Rolls of Citizens and Freedmen of the Five Civilized Tribes', []],
    ['Dawes Rolls: Indians, Freedmen and Intermarried Whites', []],
    ['Roll of Choctaw, Chickasaw and Creek', ['Choctaw', 'Chickasaw', 'Creek']],
    // The nations had counties and towns of their own
    ['Choctaw Nation, Atoka County, 1885 Census', ['Choctaw']],
    ['Creek Nation, Coweta Town, 1895 Roll', ['Creek']],
    ['1885 Choctaw Nation Census, transcribed 1984', ['Choctaw']],
    // Taken by Indian agents, in federal census years too
    ['Census of the Menominee Tribe, 1915', ['Menominee']],
    ['Census of the Osage Indians, 1910', ['Osage']],
    ['Henderson Rolls, 1835', []],
    ['Dawes Rolls: Cherokees, Delawares, Freedmen', ['Cherokee', 'Delaware']],
    // The nation after the record, and other ways of writing the breaks
    ['Enrollment Cards, Choctaw Nation', ['Choctaw']],
    ['Census, Choctaw Nation, 1885', ['Choctaw']],
    ['Choctaw Nation (1885) Census', ['Choctaw']],
    ['Choctaw Nation – 1885 Census', ['Choctaw']],
    ['Choctaw Enrollment Jackets', ['Choctaw']],
    ['Enrollment of Choctaw Newborn, Act of 1905', ['Choctaw']],
    // "U.S." as the place, not the census taker
    ['Oklahoma, U.S., Choctaw Nation Census, 1885', ['Choctaw']],
    ['Poarch Creek Indians Roll', ['Creek']],
    ['Census of the Upper Creek Nation, 1832', ['Creek']],
  ])('reads a roll or census known by its nation: %s', (title, nations) => {
    expect(indigenousRecordNations(title)).toEqual(nations)
  })

  it.each([
    'Marriages in Chickasaw County, Mississippi',
    'Choctaw County, Alabama, Deeds',
    'Cherokee County Tax Rolls',
    'Cherokee County, Georgia, Voter Rolls',
    'Seneca, New York, Tax Roll',
    'Roll of Honor, Seneca County',
    'Delaware Militia Muster Rolls',
    'Muster Roll of the Cherokee Rifles',
    'Miami Voter Rolls',
    'Omaha Enrollment Records',
    'Mohawk, New York, State Census, 1855',
    'Cherokee, Georgia, 1850 Census',
    'Choctaw Methodist Church Membership Roll',
    // Everyone living there was counted, settlers too
    '1900 Census, Choctaw Nation, Indian Territory',
    'Choctaw Nation, 1900 U.S. Federal Census',
    'Chickasaw Nation, Indian Territory, 1910 Census',
    'Oklahoma, Indian and Pioneer Historical Collection',
    // Citizens of the nation, listed apart from those by blood
    'Choctaw Freedmen Rolls',
    'Dawes Rolls, Chickasaw Freedmen',
    'Cherokee Intermarried White Roll',
    'Choctaw Nation Citizens by Intermarriage, Enrollment Cards',
    'Choctaw Citizens by Marriage Roll',
    'Dawes Rolls, Citizens by Intermarriage',
    // What a family claimed, not what was accepted
    'Applications for Identification as Mississippi Choctaw',
    'Applications for Enrollment of Choctaw Newborn, Act of 1905',
    'Applications for Enrollment of the Commission to the Five Civilized Tribes',
    'Choctaw Nation Intermarried Citizens Roll',
    'Dawes Rolls, Intermarried Whites and Freedmen',
    'Dawes Rolls, Intermarried Citizens and Freedmen',
    // Soldiers who fought the nation, or were posted at a fort named for it
    'Muster Rolls of the Seminole Indian War',
    'Seminole Indian Wars, Muster Rolls',
    'Cherokee War Muster Rolls',
    'Fort Apache Muster Rolls',
    // Places
    'Mohawk Valley Muster Rolls',
    'Muster Rolls of the Mohawk Valley',
    'Cherokee Strip Homesteaders Roll',
    'Muster Roll of Seneca, New York',
    'Tax Rolls of Cherokee, Georgia',
    'Honor Roll of Seneca, New York',
    'Churchill Roll of Honour',
    // Others who lived there
    'Roll of Teachers in the Choctaw Nation',
    'Census of Whites in the Cherokee Nation, 1890',
    'Choctaw Nation, Indian Territory, Twelfth Census',
    'Choctaw Nation, 1907 Census',
    '1880 U.S. Census, Cherokee Nation',
    'Roll of Whites, Choctaw Nation',
    'Cherokee Nation Slave Rolls',
    'Cherokee Nation Census (Slave Schedule)',
    // Clubs and schools named for a nation
    'Choctaw Lodge Membership Roll',
    'Roll of Comanche Chapter, DAR',
    'Roll of Confederate Veterans, Cherokee Camp',
    'Catawba College Student Roll',
    'Cherokee Co., Georgia, Muster Rolls',
    'Cherokee (Iowa) Muster Rolls',
    'Muster Rolls: Seminole Indian Wars',
    // About the nations, not a record of them
    'A History of the Five Civilized Tribes',
    'Five Civilized Tribes, 1900 Federal Census',
  ])('does not read a nation into: %s', (title) => {
    expect(indigenousRecordNations(title)).toBeUndefined()
  })

  it.each([
    ['Choctaw by Blood enrollment cards', { nations: ['Choctaw'], kind: 'blood', counts: true }],
    ['Armstrong Roll of Choctaws, 1831', { nations: ['Choctaw'], kind: undefined, counts: true }],
    ['Choctaw Freedmen Rolls', { nations: ['Choctaw'], kind: 'freedmen', counts: false }],
    ['Dawes Rolls, Chickasaw Freedmen', { nations: ['Chickasaw'], kind: 'freedmen', counts: false }],
    ['Applications for Enrollment of Cherokee Freedmen', { nations: ['Cherokee'], kind: 'freedmen', counts: false }],
    ['Index to the Final Rolls of Citizens and Freedmen of the Five Civilized Tribes', { nations: [], kind: 'mixed', counts: true }],
    ['Applications for Identification as Mississippi Choctaw', { nations: ['Choctaw'], kind: 'application', counts: false }],
    ['Guion Miller Applications, 1906', { nations: [], kind: 'application', counts: true }],
    ['Cherokee Intermarried White Roll', undefined],
    ['Cherokee Nation Slave Rolls', undefined],
    ['Cherokee County Freedmen Marriages', undefined],
    ['Cherokee County Marriage Applications', undefined],
    ['Omaha Freedmen Society Minutes', undefined],
    ['Creek Freedmen Roll', { nations: ['Creek'], kind: 'freedmen', counts: false }],
    ['Seminole Freedmen Enrollment Cards', { nations: ['Seminole'], kind: 'freedmen', counts: false }],
    ['Cherokee Freedmen Applications', { nations: ['Cherokee'], kind: 'freedmen', counts: false }],
    ['Applications for Enrollment of Seminole Newborn, Act of 1905', { nations: ['Seminole'], kind: 'application', counts: false }],
    ['Applications for Identification as Mississippi Choctaw, microfilm M1301', { nations: ['Choctaw'], kind: 'application', counts: false }],
    ['Creek Enrollment Applications', { nations: ['Creek'], kind: 'application', counts: false }],
    // Others on the same roll, so it does not say which of them someone was
    ['Dawes Rolls, Intermarried Whites and Freedmen', { nations: [], kind: undefined, counts: false }],
    ['Choctaw by Blood and Intermarried Whites, Enrollment Cards', { nations: ['Choctaw'], kind: 'mixed', counts: true }],
    ['Choctaw by Blood and Intermarriage, Enrollment Cards', { nations: ['Choctaw'], kind: 'mixed', counts: true }],
    ['Cherokee Freedmen Tax Roll', undefined],
    // Applications to something else, in a place or a club with a nation's name
    ['Omaha, Nebraska, Citizenship Applications', undefined],
    ['Delaware Citizenship Applications', undefined],
    ['Delaware Freedmen Applications', undefined],
    ["Freedmen's Bank Applications, Natchez, Mississippi", undefined],
    ['Membership Applications, Cherokee Chapter, DAR', undefined],
    ['Choctaw Methodist Church Membership Applications', undefined],
  ])('tells who a record lists: %s', (title, read) => {
    expect(readRecordTitle(title)).toEqual(read)
  })

  it('links to every government it knows of a nation, and to all five for a record that does not say which', () => {
    const names = (...titles: string[]) => nationSites(titles.map((title) => ({ title, nations: readRecordTitle(title)!.nations }))).map((s) => s.name)
    expect(names('1831 Choctaw Roll')).toEqual(['Choctaw Nation of Oklahoma', 'Mississippi Band of Choctaw Indians', 'Jena Band of Choctaw Indians'])
    expect(names('1900 Ojibwe Roll')).toEqual(names('1900 Chippewa Roll'))
    expect(names('Roll of the Muscogee (Creek) Nation')).toEqual(['Muscogee (Creek) Nation'])
    expect(names('Dawes Census Cards for Five Civilized Tribes')).toHaveLength(5)
    expect(names('Dawes Rolls, Chickasaw')).toEqual(['Chickasaw Nation'])
    expect(names('Menominee Tribe Roll')).toEqual([])
    // Known by who took them, and all of the Cherokee
    for (const title of ['Guion Miller Applications, 1906', 'Baker Roll, 1924', 'Drennen Rolls']) expect(names(title)).toEqual(names('1835 Cherokee Roll'))
    // Another record's nation does not say which of the five it was, unless it is one of them
    expect(names('Census of the Menominee Tribe, 1910', 'Dawes Census Cards for Five Civilized Tribes')).toHaveLength(5)
    expect(names('1818 Chickasaw Roll', 'Dawes Census Cards for Five Civilized Tribes')).toEqual(['Chickasaw Nation'])
  })

  it('lists a Freedmen roll among the records of a person, and not as evidence', () => {
    const b = family()
    cite(b, 4, 'Choctaw Freedmen Rolls')
    expect(nationRecordsOf(b.t, b.t.people[4])).toMatchObject([{ sourceId: 1, kind: 'freedmen' }])
    expect(personRecordEvidence(b.t, b.t.people[4])).toBeUndefined()
    expect(nationRecordsOf(b.t, b.t.people[5])).toEqual([])
  })

  it('lists the record of a household census for everyone it is shared with, and not for a hidden household', () => {
    const b = family()
    cite(b, 1, 'U.S., Indian Census Rolls, 1885-1940')
    const [census, naming] = [b.event(4, 'Census', yearDate(1935)), b.event(4, 'Naming', yearDate(1936))]
    for (const e of [census, naming]) b.t.events[e].citationIds.push(1)
    b.share(census, 5, 'Wife').share(naming, 3, 'Witness')
    expect(nationRecordsOf(b.t, b.t.people[5])).toMatchObject([{ sourceId: 1 }])
    expect(nationRecordsOf(b.t, b.t.people[3])).toEqual([])
    expect(nationRecordsOf(b.t, b.t.people[5], (p) => p.id === 4)).toEqual([])
  })

  it('finds people cited directly or through their own events', () => {
    const b = family()
    cite(b, 4, 'U.S., Indian Census Rolls, 1885-1940')
    const ev = b.event(5, 'Residence', yearDate(1940))
    cite(b, 3, 'Treaty with the Menominee, 1831')
    // Move 3's citation onto 5's event
    b.t.events[ev].citationIds.push(...b.t.people[3].citationIds.splice(0))
    const found = recordEvidence(b.t)
    expect(found.get(4)).toMatchObject({ sourceIds: [1], groups: [NATION_NOT_NAMED] })
    expect(found.get(5)).toMatchObject({ sourceIds: [2], groups: ['Menominee'] })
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

describe('what a record calls a person', () => {
  // Fictional: a parish register that describes the bride, cited for several people
  const REGISTER = 'Marriage 1702, Sainte-Odile: bride "Hale Corwin huronne, fille de Ezra Tessier et de Mara Lisle", of the Huron country.'
  const said = (text: string, b = family(), id = 5) => describedAs(text, b.t.people[id]).map((d) => `${d.group}${d.indigenous ? ' *' : ''}`)

  it('reads the description that follows the person’s own name', () => {
    const b = family()
    expect(describedAs(REGISTER, b.t.people[5])).toEqual([{ word: 'huronne', group: 'Huron', indigenous: true }])
    expect(describedAs('Corwin, Hale, Huronne, b 1680', b.t.people[5])).toEqual([{ word: 'Huronne', group: 'Huron', indigenous: true }])
    expect(describedAs('Hale Corwin was a Chippewa woman of La Pointe', b.t.people[5])).toEqual([{ word: 'Chippewa woman', group: 'Chippewa', indigenous: true }])
    expect(said('Hale Corwin, of the Wyandot nation')).toEqual(['Wyandot *'])
    expect(said('Hale Corwin, sauvagesse')).toEqual([`${NATION_NOT_NAMED} *`])
    expect(describedAs('Hale Corwin, abénaquise', b.t.people[5])[0]).toMatchObject({ word: 'abénaquise', group: 'Abenaki' })
  })

  it('knows nations across the continent, by the names records use', () => {
    expect(said('Hale Corwin, a Navajo woman')).toEqual(['Navajo *'])
    expect(said('Hale Corwin was listed as a Nez Perce Indian')).toEqual(['Nez Perce *'])
    expect(said('Hale Corwin, enrolled as a Choctaw by blood')).toEqual(['Choctaw *'])
    expect(said('Hale Corwin, a member of the Tlingit nation')).toEqual(['Tlingit *'])
    expect(said('Hale Corwin, of Mi’kmaq descent')).toEqual(['Mi’kmaq *'])
    expect(said('Hale Corwin, india de nación apache')).toEqual(['Apache *'])
    expect(said('Hale Corwin, full-blood Lakota')).toEqual(['Lakota *'])
    expect(said('Hale Corwin was part Cherokee')).toEqual(['Cherokee *'])
    expect(said('Hale Corwin, 1/4 Chippewa, age 6')).toEqual(['Chippewa *'])
    expect(said('Wife Hale Corwin, an Ojibwa (see the 1989 study)')).toEqual(['Ojibwa *'])
    expect(said('Hale Corwin, a Huron County farmer')).toEqual([])
    expect(said('Hale Corwin, a Seneca Falls weaver')).toEqual([])
    // A name that is also a city needs wording that cannot mean the city
    expect(said('Hale Corwin, an Omaha woman')).toEqual([])
    expect(said('Hale Corwin, an Omaha Indian')).toEqual(['Omaha *'])
    expect(said('Hale Corwin, of the Miami tribe')).toEqual(['Miami *'])
    expect(indigenousRecordNations('Indian Census Rolls, Cheyenne River Agency, South Dakota')).toEqual([])
    expect(indigenousRecordNations('Indian Census Rolls, Crow Creek')).toEqual([])
    expect(indigenousRecordNations('Indian Census Rolls of the Sac and Fox, with the Muscogee (Creek) roll')).toEqual(['Sac', 'Fox', 'Muscogee', 'Creek'])
  })

  it('reads any people a record names, not only Indigenous nations', () => {
    expect(said('Hale Corwin, of Scottish descent')).toEqual(['Scottish'])
    expect(said('Hale Corwin was of French Canadian parentage')).toEqual(['French Canadian'])
    expect(said('Hale Corwin, of Huguenot extraction')).toEqual(['Huguenot'])
    expect(said('Hale Corwin, anglaise de nation')).toEqual(['English'])
    expect(said('Hale Corwin, de nation irlandaise')).toEqual(['Irish'])
    expect(said('Hale Corwin, acadienne')).toEqual(['Acadian'])
    expect(said('Hale Corwin, of the Cherokee descent')).toEqual(['Cherokee *'])
    // Not a people: a boast, a faith, a race label, or no value at all
    expect(said('Hale Corwin, of noble descent')).toEqual([])
    expect(said('Hale Corwin, of Royal descent')).toEqual([])
    expect(said('Hale Corwin, of Quaker stock')).toEqual([])
    expect(said('Name: Hale Corwin; Ethnicity: White')).toEqual([])
    expect(said('Name: Hale Corwin; Ethnic Origin: Unknown')).toEqual([])
  })

  it('reads a labelled field for the person the record is about', () => {
    expect(said('Name: Hale Corwin; Age: 40; Racial or Tribal Origin: Scotch')).toEqual(['Scotch'])
    expect(said('Hale Corwin, Race or People: Hebrew')).toEqual(['Hebrew'])
    expect(said('Name: Hale Corwin; Tribe: Wenonah Band; Roll: 12')).toEqual(['Wenonah Band *'])
    expect(said('Name: Hale Corwin\nTribe: Chippewa\nAge: 9')).toEqual(['Chippewa *'])
    expect(said('Name: Hale Corwin; Racial or Tribal Origin: North American Indian')).toEqual([`${NATION_NOT_NAMED} *`])
    // Not the spouse named in the same entry, and not the next person in a list
    const b = family()
    expect(said('Name: Hale Corwin; Spouse: Ezra Ashby; Tribe: Chippewa', b, 4)).toEqual([])
    expect(said('Name: Hale Corwin; Tribe: Chippewa\nName: Ezra Ashby; Tribe: Dakota', b, 4)).toEqual(['Dakota *'])
    expect(said('Name: Hale Corwin; Tribe: Chippewa\nName: Ezra Ashby; Tribe: Dakota', b, 5)).toEqual(['Chippewa *'])
    // No name, or a value with no clear end: nothing is read
    expect(said('Year: 1900; Census Place: Ashland; Tribe: Chippewa')).toEqual([])
    expect(said('Name: Hale Corwin Tribe: Chippewa Birth Date: 1880')).toEqual([])
  })

  it('says nothing about other people the same record is cited for', () => {
    const b = family()
    // The groom, and a parent named further along in the same entry
    expect(describedAs(REGISTER, b.t.people[4])).toEqual([])
    expect(describedAs(REGISTER, b.t.people[3])).toEqual([])
    // Someone else stands between the name and the description
    expect(said('Ezra Ashby and Hale Corwin, a Chippewa woman', b, 4)).toEqual([])
    expect(said('Ezra Ashby, Hale Corwin huronne', b, 4)).toEqual([])
    expect(said('Ezra, son of a Chippewa woman', b, 4)).toEqual([])
    expect(said('Ezra Ashby married a Chippewa woman', b, 4)).toEqual([])
    expect(said('Ezra, child of Hale Corwin (claimant), 1/4 Chippewa', b, 4)).toEqual([])
    // A shared surname is not enough
    b.person(6, 'Jude', 'Corwin', 'M', yearDate(1930))
    expect(said('Corwin, Hale, Huronne', b, 6)).toEqual([])
  })

  it('does not take a nation’s name for a description when it is a place or an event', () => {
    expect(said('Hale Corwin, Ottawa, Ontario')).toEqual([])
    expect(said('Hale Corwin of Huron County, Michigan')).toEqual([])
    expect(said('Hale Corwin, born on Sugar Creek')).toEqual([])
    expect(said('Hale Corwin, killed in the Iroquois attack on the Huron missions')).toEqual([])
    expect(said('Hale Corwin, Miami, Florida')).toEqual([])
    expect(said('Hale Corwin, killed by Sioux Indians')).toEqual([])
    expect(said('Hale Corwin moved to the Cherokee Nation')).toEqual([])
    expect(said('Hale Corwin traded with the Huron people')).toEqual([])
  })

  it('counts as record evidence, off until asked for, and says where it came from', () => {
    const b = family()
    cite(b, 5, 'Parish registers of Sainte-Odile', REGISTER)
    cite(b, 4, 'Parish registers of Sainte-Odile', REGISTER)
    const ev = personRecordEvidence(b.t, b.t.people[5])!
    expect(ev).toMatchObject({ sourceIds: [], groups: ['Huron'], indigenous: true })
    expect(evidenceText(b.t, ev)).toEqual(['Described as “huronne” in Parish registers of Sainte-Odile'])
    expect(personRecordEvidence(b.t, b.t.people[4])).toBeUndefined()
    expect(groupShares(b.t, 1).some((s) => s.name === 'Huron')).toBe(false)
    expect(groupShares(b.t, 1, { withRecords: true }).find((s) => s.name === 'Huron')).toMatchObject({ value: 25, fromRecords: true, people: [5] })
  })

  it('counts another people the same way, without calling it Indigenous', () => {
    const b = family()
    cite(b, 5, 'History of Ashby County', 'Hale Corwin, of Scottish descent, settled here in 1950')
    const ev = personRecordEvidence(b.t, b.t.people[5])!
    expect(ev).toMatchObject({ groups: ['Scottish'], indigenous: false })
    expect(evidenceText(b.t, ev)).toEqual(['Described as “of Scottish descent” in History of Ashby County'])
    expect(groupShares(b.t, 1, { withRecords: true }).find((s) => s.name === 'Scottish')).toMatchObject({ value: 25, fromRecords: true })
    const connections = heritageConnections(b.t, b.t.people[2])
    expect(connections.has('scottish')).toBe(true)
    expect(connections.has(INDIGENOUS)).toBe(false)
  })

  it('counts a person once when records use two names for one nation', () => {
    const b = family()
    cite(b, 5, 'Treaty with the Chippewa, 1826, schedule', 'Hale Corwin, an Ojibwe woman, and her children')
    const ev = personRecordEvidence(b.t, b.t.people[5])!
    expect(ev.groups).toEqual(['Chippewa'])
    expect(evidenceText(b.t, ev)).toEqual(['Named in Treaty with the Chippewa, 1826, schedule', 'Described as “Ojibwe woman” in Treaty with the Chippewa, 1826, schedule'])
  })

  it('connects the family to that nation’s history', () => {
    const b = family()
    cite(b, 5, 'Parish registers of Sainte-Odile', REGISTER)
    const connections = heritageConnections(b.t, b.t.people[2])
    expect(connections.has('huron')).toBe(true)
    expect(historyFor(1640, 1700, ['Canada'], connections).map((h) => h.title)).toContain('Dispersal of the Wendat')
    expect(historyFor(1640, 1700, ['Canada']).map((h) => h.title)).not.toContain('Dispersal of the Wendat')
  })

  it('keeps a share from many generations back instead of rounding it away', () => {
    const b = new TreeBuilder()
    // A single line twelve generations deep, each person the only recorded parent of the last
    for (let i = 1; i <= 13; i++) b.person(i, `Gen${i}`, 'Ashby', 'F', yearDate(2000 - i * 25))
    for (let i = 1; i < 13; i++) b.family(undefined, i + 1, [i])
    fact(b, 13, 'Tribe', 'Wenonah Band')
    const share = groupShares(b.t, 1).find((s) => s.name === 'Wenonah Band')!
    expect(share.value).toBeGreaterThan(0)
    expect(share.value).toBeLessThan(0.1)
  })
})

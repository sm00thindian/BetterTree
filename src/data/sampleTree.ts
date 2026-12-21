import type { Citation, Family, Person, Sex, TreeData, TreeEvent } from '../lib/model'
import { inferCountry, placeKey, splitPlace } from '../lib/places'
import { parseRMDate } from '../lib/rmdate'
import { SAMPLE_TREE_ID } from '../lib/storage'

// A made-up family, so a visitor can look around before opening a tree of
// their own. Every person is fictional: the names are drawn from lists by a
// fixed pseudo-random sequence, so the tree is the same on every device. The
// places are real, with their coordinates, so the map works without a lookup.
// A few mistakes are planted on purpose so the Review page has something to show.

export const SAMPLE_TREE_NAME = 'Sample family (made up)'

type Line = 'no' | 'ie' | 'fr' | 'sc'

const PLACES: [name: string, lat: number, lng: number][] = [
  ['Bergen, Norway', 60.391, 5.322],
  ['Decorah, Winneshiek, Iowa, United States', 43.303, -91.786],
  ['Minneapolis, Hennepin, Minnesota, United States', 44.978, -93.265],
  ['Cork, Ireland', 51.898, -8.476],
  ['Boston, Suffolk, Massachusetts, United States', 42.36, -71.058],
  ['Lowell, Middlesex, Massachusetts, United States', 42.633, -71.316],
  ['Trois-Rivières, Québec, Canada', 46.343, -72.543],
  ['Montréal, Québec, Canada', 45.502, -73.567],
  ['Duluth, St. Louis, Minnesota, United States', 46.787, -92.1],
  ['Inverness, Scotland', 57.478, -4.225],
  ['Pictou, Nova Scotia, Canada', 45.676, -62.709],
  ['Halifax, Nova Scotia, Canada', 44.649, -63.575],
  // The same town as a clerk might spell it, for the place-variant review
  ['Trois Rivieres, Quebec, Canada', 46.343, -72.543],
]
const P = { bergen: 1, decorah: 2, minneapolis: 3, cork: 4, boston: 5, lowell: 6, troisRivieres: 7, montreal: 8, duluth: 9, inverness: 10, pictou: 11, halifax: 12, troisRivieresVariant: 13 }

/** Where a family of this line lived in a given year */
function home(line: Line, year: number): number {
  if (line === 'no') return year < 1868 ? P.bergen : year < 1926 ? P.decorah : P.minneapolis
  if (line === 'ie') return year < 1881 ? P.cork : year < 1905 ? P.boston : year < 1941 ? P.lowell : P.minneapolis
  if (line === 'fr') return year < 1900 ? P.troisRivieres : year < 1946 ? P.montreal : P.duluth
  return year < 1863 ? P.inverness : year < 1890 ? P.pictou : year < 1936 ? P.halifax : P.duluth
}

const GIVEN: Record<Line, Record<'M' | 'F', string[]>> = {
  no: { M: ['Anders', 'Halvor', 'Knut', 'Sigurd', 'Torvald', 'Einar', 'Leif', 'Nils', 'Gunnar', 'Oskar'], F: ['Ingrid', 'Sigrid', 'Astrid', 'Marit', 'Solveig', 'Kari', 'Ragnhild', 'Gudrun', 'Liv', 'Tora'] },
  ie: { M: ['Cormac', 'Declan', 'Eamon', 'Fergus', 'Niall', 'Padraig', 'Ronan', 'Tadhg', 'Colm', 'Lorcan'], F: ['Aoife', 'Brigid', 'Maeve', 'Nuala', 'Orla', 'Roisin', 'Sinead', 'Una', 'Deirdre', 'Grainne'] },
  fr: { M: ['Aurèle', 'Basile', 'Cyprien', 'Donat', 'Eugène', 'Fabien', 'Gédéon', 'Honoré', 'Léandre', 'Octave'], F: ['Adèle', 'Célestine', 'Delphine', 'Émérence', 'Fabienne', 'Georgette', 'Hortense', 'Léonie', 'Odile', 'Zélie'] },
  sc: { M: ['Alasdair', 'Callum', 'Duncan', 'Ewan', 'Hamish', 'Lachlan', 'Murdo', 'Ruaridh', 'Gregor', 'Angus'], F: ['Ailsa', 'Catriona', 'Elspeth', 'Fiona', 'Isobel', 'Kirsty', 'Morag', 'Rhona', 'Mairi', 'Shona'] },
}
/** Names for children born in the United States after 1900, whatever the line */
const LATER: Record<'M' | 'F', string[]> = {
  M: ['Walter', 'Harold', 'Raymond', 'Dale', 'Glenn', 'Roger', 'Stanley', 'Vernon', 'Lyle', 'Wayne'],
  F: ['Doris', 'Evelyn', 'Marjorie', 'Joyce', 'Lois', 'Carol', 'Shirley', 'Phyllis', 'Elaine', 'Marlys'],
}
const SURNAMES: Record<Line, string[]> = {
  no: ['Bakkelund', 'Tveiten', 'Rønning', 'Solheim', 'Lindvik', 'Aasland', 'Nordbø', 'Fjeldstad'],
  ie: ['Corrigan', 'Dunleavy', 'Fallon', 'Garrity', 'Hanrahan', 'Mulcahy', 'Tierney', 'Scanlon'],
  fr: ['Beaulac', 'Charest', 'Dandurand', 'Lafrenière', 'Marchildon', 'Normandin', 'Pellerin', 'Rivard'],
  sc: ['Kinnaird', 'MacAskill', 'Urquhart', 'Dunbar', 'Chisholm', 'Lamont', 'Matheson', 'Gillanders'],
}
const WORK: Record<Line, string[]> = {
  no: ['Fisherman', 'Farmer', 'Farmer', 'Grain elevator operator', 'Machinist'],
  ie: ['Farm laborer', 'Dock laborer', 'Mill hand', 'Streetcar conductor', 'Letter carrier'],
  fr: ['Farmer', 'Lumberman', 'Carpenter', 'Paper mill worker', 'Railway clerk'],
  sc: ['Crofter', 'Shipwright', 'Coal miner', 'Schoolteacher', 'Ore dock foreman'],
}
const FAITH: Record<Line, string> = { no: 'Lutheran', ie: 'Catholic', fr: 'Catholic', sc: 'Presbyterian' }
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** The first place of each source's records, with the source's title */
const SOURCES = [
  'Church books of Bergen, christenings, marriages and burials',
  'United States census, Winneshiek County, Iowa',
  'Minnesota birth and death index',
  'Catholic parish registers of Cork and Ross',
  'Massachusetts vital records, births, marriages and deaths',
  'Registres paroissiaux de Trois-Rivières, baptêmes, mariages et sépultures',
  'Old parish registers of Inverness',
  'Nova Scotia vital statistics',
  'Settlers of Pictou County: a local history',
  'Passenger lists, Bergen to Québec',
]
const S = { bergen: 1, iowaCensus: 2, minnesota: 3, cork: 4, massachusetts: 5, troisRivieres: 6, inverness: 7, novaScotia: 8, pictouHistory: 9, passengers: 10 }
const SOURCE_FOR_PLACE: Record<number, number> = {
  [P.bergen]: S.bergen,
  [P.decorah]: S.iowaCensus,
  [P.minneapolis]: S.minnesota,
  [P.duluth]: S.minnesota,
  [P.cork]: S.cork,
  [P.boston]: S.massachusetts,
  [P.lowell]: S.massachusetts,
  [P.troisRivieres]: S.troisRivieres,
  [P.troisRivieresVariant]: S.troisRivieres,
  [P.montreal]: S.troisRivieres,
  [P.inverness]: S.inverness,
  [P.pictou]: S.novaScotia,
  [P.halifax]: S.novaScotia,
}

/** A fixed sequence of numbers in [0, 1), so the family is the same every time */
function sequence(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const pad = (n: number, width = 2) => String(n).padStart(width, '0')
/** A RootsMagic date: a full date, or "about" a year when no month is given */
const date = (year: number, month = 0, day = 0) => parseRMDate(`D.+${pad(year, 4)}${pad(month)}${pad(day)}.${month ? '.' : 'A'}+00000000..`)

export function buildSampleTree(): TreeData & { id: string } {
  const next = sequence(1988)
  const between = (lo: number, hi: number) => lo + Math.floor(next() * (hi - lo + 1))
  const chance = (p: number) => next() < p

  const t: TreeData & { id: string } = {
    version: 1,
    id: SAMPLE_TREE_ID,
    // A fixed moment, not the day it was opened: nothing about the sample changes
    importedAt: '2026-12-25T00:00:00.000Z',
    sourceName: 'sample',
    rootPersonId: 1,
    people: {},
    families: {},
    events: {},
    places: {},
    sources: {},
    citations: {},
    media: {},
  }
  PLACES.forEach(([name, lat, lng], i) => {
    const country = inferCountry(name)
    t.places[i + 1] = { id: i + 1, name, parts: splitPlace(name), country, key: placeKey(name), geo: { lat, lng, label: name, country } }
  })
  SOURCES.forEach((name, i) => (t.sources[i + 1] = { id: i + 1, name, citationIds: [] }))

  let eventId = 0
  let citationId = 0
  let familyId = 0
  let extraId = 100

  const cite = (sourceId: number, page: string): number => {
    const c: Citation = { id: ++citationId, sourceId, page, urls: [] }
    t.citations[c.id] = c
    t.sources[sourceId].citationIds.push(c.id)
    return c.id
  }
  const event = (owner: Person | Family, type: string, d: ReturnType<typeof date>, placeId?: number, details = ''): TreeEvent => {
    const e: TreeEvent = { id: ++eventId, type, ownerType: 'fatherId' in owner || 'childIds' in owner ? 'family' : 'person', ownerId: owner.id, date: d, placeId, details, note: '', citationIds: [] }
    t.events[e.id] = e
    owner.eventIds.push(e.id)
    return e
  }

  interface Life {
    line: Line
    born: number
    died?: number
  }
  const lives = new Map<number, Life>()

  const person = (id: number, given: string, surname: string, sex: Sex, line: Line, born: number, died: number | undefined): Person => {
    const p: Person = {
      id, sex, given, surname, prefix: '', suffix: '', nickname: '', fullName: `${given} ${surname}`,
      altNames: [], living: died === undefined, note: '', parentFamilyIds: [], spouseFamilyIds: [], eventIds: [], mediaIds: [], citationIds: [],
    }
    t.people[id] = p
    lives.set(id, { line, born, died })
    // Recent dates are known to the day; older ones only to the year
    const exact = born >= 1850
    p.birthEventId = event(p, 'Birth', exact ? date(born, between(1, 12), between(1, 28)) : date(born), home(line, born)).id
    if (died !== undefined) p.deathEventId = event(p, 'Death', died >= 1850 ? date(died, between(1, 12), between(1, 28)) : date(died), home(line, died)).id
    return p
  }

  /** The line of an ancestor numbered the usual way: a person's father is twice their number, their mother one more */
  const lineOf = (n: number): Line => {
    if (n === 3) return 'fr'
    let top = n
    while (top > 7) top >>= 1
    return top === 5 ? 'ie' : top === 6 ? 'fr' : top === 7 ? 'sc' : 'no'
  }
  const pools = new Map<string, string[]>()
  /** The next unused name from a list, starting over when it runs out */
  const draw = (key: string, list: string[]) => {
    if (!pools.get(key)?.length) pools.set(key, [...list])
    const pool = pools.get(key)!
    return pool.splice(Math.floor(next() * pool.length), 1)[0]
  }
  const givenFor = (line: Line, sex: 'M' | 'F', born: number, family: string) => (born >= 1900 && home(line, born) !== P.montreal && home(line, born) !== P.halifax ? draw(`later|${sex}|${family}`, LATER[sex]) : draw(`${line}|${sex}|${family}`, GIVEN[line][sex]))

  // Ancestors, six generations: the home person is 1, parents 2 and 3, and so on
  const surname = new Map<number, string>([[1, 'Haugen']])
  const born = new Map<number, number>([[1, 1988]])
  const LAST = 63
  for (let n = 1; n <= LAST; n++) {
    const line = lineOf(n)
    // The Irish line stops a generation early, as many do
    if (n >= 32 && line === 'ie') continue
    if (n > 1) {
      const child = n >> 1
      if (!born.has(child)) continue
      born.set(n, born.get(child)! - (n % 2 ? between(22, 28) : between(26, 32)))
      surname.set(n, n % 2 ? draw(`surname|${line}`, SURNAMES[line]) : surname.get(child)!)
    }
    const sex: Sex = n === 1 ? 'F' : n % 2 ? 'F' : 'M'
    const year = born.get(n)!
    const died = year >= 1955 ? undefined : Math.min(year + between(58, 89), 2019)
    const given = n === 1 ? 'Nora' : givenFor(line, sex as 'M' | 'F', year, 'ancestors')
    person(n, given, surname.get(n)!, sex, line, year, died)
  }

  // Each couple's family: the ancestor, and brothers and sisters around them
  for (let n = 1; n <= LAST >> 1; n++) {
    const father = t.people[2 * n]
    const mother = t.people[2 * n + 1]
    if (!father || !mother || !t.people[n]) continue
    const fam: Family = { id: ++familyId, fatherId: father.id, motherId: mother.id, childIds: [n], eventIds: [], citationIds: [] }
    t.families[fam.id] = fam
    father.spouseFamilyIds.push(fam.id)
    mother.spouseFamilyIds.push(fam.id)
    t.people[n].parentFamilyIds.push(fam.id)

    const line = lineOf(n)
    const anchor = born.get(n)!
    const motherBorn = born.get(2 * n + 1)!
    const years = new Set<number>([anchor])
    const wanted = anchor < 1900 ? between(3, 5) : anchor < 1950 ? between(2, 3) : 1
    for (let tries = 0; years.size <= wanted && tries < 30; tries++) {
      const y = anchor + between(-7, 9)
      // A mother between 19 and 42, and a year to herself for each child
      if (y - motherBorn >= 19 && y - motherBorn <= 42 && !years.has(y) && !years.has(y - 1) && !years.has(y + 1)) years.add(y)
    }
    for (const y of years) {
      if (y === anchor) continue
      const sex: Sex = chance(0.5) ? 'M' : 'F'
      // Before 1900 about one child in five does not reach the age of five
      const died = y < 1900 && chance(0.2) ? y + between(0, 4) : y >= 1955 ? undefined : Math.min(y + between(45, 90), 2021)
      const sib = person(extraId++, givenFor(line, sex as 'M' | 'F', y, `family ${fam.id}`), surname.get(n)!, sex, line, y, died)
      sib.parentFamilyIds.push(fam.id)
      fam.childIds.push(sib.id)
    }
    fam.childIds.sort((a, b) => lives.get(a)!.born - lives.get(b)!.born)
    const first = lives.get(fam.childIds[0])!.born
    const wed = first - between(1, 2)
    // Weddings were held in the bride's parish
    event(fam, 'Marriage', wed >= 1850 ? date(wed, between(1, 12), between(1, 28)) : date(wed), home(lineOf(2 * n + 1), wed))
  }

  // Lives: work, faith, the crossing, and military service
  for (const p of Object.values(t.people)) {
    const { line, born: b, died } = lives.get(p.id)!
    const adult = b + 24
    if (died !== undefined && died - b < 18) continue
    if (died === undefined && b > 1975) continue
    const alive = (year: number) => died === undefined || died > year
    if (alive(adult) && (p.sex === 'M' || chance(0.3))) {
      const era = Math.max(0, Math.min(4, Math.floor((adult - 1850) / 28)))
      const job = p.sex === 'M' ? WORK[line][era] : ['Seamstress', 'Mill hand', 'Schoolteacher', 'Midwife', 'Telephone operator'][era]
      event(p, 'Occupation', date(adult), home(line, adult), job)
    }
    if (b < 1940) event(p, 'Religion', date(b + 14), home(line, b + 14), FAITH[line])
    const from = t.places[home(line, b)]
    const to = died !== undefined ? t.places[home(line, died)] : undefined
    if (to && from.country !== to.country) {
      // The first year the family's home was in another country
      let moved = b + 1
      while (moved < died! && t.places[home(line, moved)].country === from.country) moved++
      if (moved < died!) event(p, 'Immigration', date(moved), home(line, moved), `From ${from.parts[0]} to ${t.places[home(line, moved)].parts[0]}`)
    }
    if (p.sex === 'M' && alive(1918) && b >= 1889 && b <= 1899 && t.places[home(line, 1917)].country === 'United States') event(p, 'Military', date(1917), home(line, 1917), 'Army, First World War')
    if (p.sex === 'M' && alive(1945) && b >= 1919 && b <= 1926) event(p, 'Military', date(1943), home(line, 1943), t.places[home(line, 1943)].country === 'Canada' ? 'Royal Canadian Navy, Second World War' : 'Navy, Second World War')
  }

  // Sources. About one person in six has none yet, which the Review page points out.
  const parents = (p: Person) => {
    const fam = t.families[p.parentFamilyIds[0]]
    return fam ? ([t.people[fam.fatherId!], t.people[fam.motherId!]] as const) : undefined
  }
  for (const p of Object.values(t.people)) {
    if (p.id !== 1 && chance(0.17)) continue
    for (const eid of [p.birthEventId, p.deathEventId]) {
      const e = eid ? t.events[eid] : undefined
      if (!e?.placeId) continue
      const sourceId = SOURCE_FOR_PLACE[e.placeId]
      const when = e.date.month ? `${e.date.day} ${MONTHS[e.date.month - 1]} ${e.date.year}` : `${e.date.year}`
      const pair = parents(p)
      let page = `${e.type} of ${p.fullName}, ${when}`
      if (sourceId === S.troisRivieres) {
        const child = p.sex === 'F' ? 'fille' : 'fils'
        page = e.type === 'Birth' ? `Baptême de ${p.fullName}${pair ? `, ${child} de ${pair[0].fullName} et de ${pair[1].fullName}` : ''}, ${e.date.year}` : `Sépulture de ${p.fullName}, ${e.date.year}`
      } else if (sourceId === S.iowaCensus) page = `${e.type === 'Birth' ? 1900 : 1920} census, household of ${pair ? pair[0].fullName : p.fullName}: ${p.fullName}`
      e.citationIds.push(cite(sourceId, page))
    }
    const crossing = p.eventIds.map((id) => t.events[id]).find((e) => e.type === 'Immigration')
    if (crossing && lives.get(p.id)!.line === 'no') crossing.citationIds.push(cite(S.passengers, `Name: ${p.fullName}; Age: ${crossing.date.year! - lives.get(p.id)!.born}; Destination: Iowa`))
  }
  for (const fam of Object.values(t.families)) {
    const e = t.events[fam.eventIds[0]]
    const [father, mother] = [t.people[fam.fatherId!], t.people[fam.motherId!]]
    if (!e?.placeId || chance(0.25)) continue
    e.citationIds.push(cite(SOURCE_FOR_PLACE[e.placeId], SOURCE_FOR_PLACE[e.placeId] === S.troisRivieres ? `Mariage de ${father.fullName} et de ${mother.fullName}, ${e.date.year}` : `Marriage of ${father.fullName} and ${mother.fullName}, ${e.date.year}`))
  }

  // What the family says of itself, and what a record says of them
  const scot = t.people[14]
  scot.citationIds.push(cite(S.pictouHistory, `${scot.fullName}, of Scottish descent, kept the ferry at the harbour for thirty years.`))
  scot.note = 'A made-up person in the sample family. Notes you keep in RootsMagic appear here.'
  for (const n of [6, 13, 24]) event(t.people[n], 'Ethnicity', date(lives.get(n)!.born), undefined, 'French Canadian')

  // Mistakes planted for the Review page
  const families = Object.values(t.families)
  // 1. A place spelled two ways
  for (const e of Object.values(t.events)) if (e.placeId === P.troisRivieres && e.id % 4 === 0) e.placeId = P.troisRivieresVariant
  // 2. A death entered before the birth: 1787 typed for 1878
  const early = Object.values(t.people).find((p) => p.id >= 100 && lives.get(p.id)!.born < 1890 && p.deathEventId)
  if (early) t.events[early.deathEventId!].date = date(lives.get(early.id)!.born - 91)
  // 3. The same child entered twice
  const twinOf = Object.values(t.people).find((p) => p.id >= 100 && p !== early && lives.get(p.id)!.born < 1900)
  if (twinOf) {
    const life = lives.get(twinOf.id)!
    const copy = person(extraId++, twinOf.given, twinOf.surname, twinOf.sex, life.line, life.born, undefined)
    copy.living = false
    const fam = families.find((f) => f.childIds.includes(twinOf.id))!
    copy.parentFamilyIds.push(fam.id)
    fam.childIds.push(copy.id)
  }
  return t
}

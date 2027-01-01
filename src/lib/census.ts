import type { Citation, Person, TreeData, TreeEvent } from './model'
import { earliest, latest } from './rmdate'
import { birthChildrenOf, birthDate, birthYear, datedAfterDeath, deathDate, deathYear, factOwners, sharedFactsOf, spousesOf } from './tree'

// Which censuses each person should be in, and which the tree already has: the
// grid a researcher otherwise keeps by hand. A census counts as found from what
// the tree records, and as still to find only when the tree itself shows the
// person alive and in that country, so a thin record gives "maybe", not an alarm.

export interface CensusSchedule {
  country: string
  /** Years of the name-by-name censuses that are open to the public */
  years: number[]
  /** A census taken over more than its named year, by the years a record may carry */
  taken?: Record<number, number[]>
  /** Years whose returns mostly do not survive, so a gap is not something to go looking for */
  lost?: Record<number, string>
  /** Censuses before this year named only the head of each household */
  headsOnlyBefore?: number
  /** A wife is listed under her husband's surname as a rule, not her own */
  marriedNames?: boolean
}

const every10 = (from: number, to: number) => Array.from({ length: (to - from) / 10 + 1 }, (_, i) => from + i * 10)

/** Country names are the app's own (`inferCountry`). A country without a list still shows the censuses its people have. */
export const CENSUS_SCHEDULES: CensusSchedule[] = [
  { country: 'United States', years: every10(1790, 1950), lost: { 1890: 'Most of the 1890 census was destroyed after a fire in 1921.' }, headsOnlyBefore: 1850, marriedNames: true },
  { country: 'United Kingdom', years: every10(1841, 1921), marriedNames: true },
  { country: 'Canada', years: every10(1851, 1931), taken: { 1851: [1851, 1852] } },
  { country: 'Ireland', years: [1901, 1911], marriedNames: true },
  { country: 'Norway', years: [1801, 1865, 1875, 1891, 1900, 1910, 1920] },
]

export type CensusStatus = 'found' | 'missing' | 'maybe' | 'lost' | 'none'

export const CENSUS_WORDS: Record<Exclude<CensusStatus, 'none'>, string> = {
  found: 'found',
  missing: 'to find',
  maybe: 'maybe',
  lost: 'records lost',
}

/** The years a record of this census may carry */
export const takenIn = (schedule: CensusSchedule, year: number) => schedule.taken?.[year] ?? [year]

/**
 * The surname to look a person up under in a census: a married woman's is her husband's where that was the
 * custom, once the tree shows them married (a marriage by then, or a child born by then).
 */
export function censusSurname(t: TreeData, p: Person, schedule: CensusSchedule, year: number): string {
  if (p.sex !== 'F' || !schedule.marriedNames) return p.surname
  const marriages = spousesOf(t, p.id).flatMap(({ spouse, familyId }) => {
    if (!spouse?.surname) return []
    const f = t.families[familyId]
    const married = f.eventIds.map((id) => t.events[id]).find((e) => e?.type === 'Marriage' && e.date.year !== undefined)?.date.year
    // Only a child of both by birth: a stepchild or an adopted one may have been born before the couple met
    const from = married ?? Math.min(...f.childIds.flatMap((c) => (t.people[c] && !f.ties?.[c] ? birthYear(t, t.people[c]) ?? [] : [])))
    return from <= year ? { from, surname: spouse.surname } : []
  })
  return marriages.sort((a, b) => a.from - b.from).at(-1)?.surname ?? p.surname
}

export type CountryOf = (placeId?: number) => string | undefined

const CENSUS = 'census|recensement|folketelling|folketælling|folkräkning|censo\\b|volkszählung'
const CENSUS_WORD = new RegExp(CENSUS, 'i')
const YEAR = '(1[5-9]\\d\\d|20\\d\\d)'
// A citation's own text can hold any number (a roll, the year it was looked up), so only a year that is
// labelled, or that stands with the word itself ("1900 census", "census of 1900"), is taken from it
const YEAR_BY_WORD = [new RegExp(`\\b${YEAR}\\b(?:\\W+\\w+){0,3}?\\W+(?:${CENSUS})`, 'i'), new RegExp(`(?:${CENSUS})\\W+(?:\\w+\\W+){0,2}?${YEAR}\\b`, 'i')]
const YEAR_IN_TEXT = [new RegExp(`\\byear:?\\s*${YEAR}\\b`, 'i'), ...YEAR_BY_WORD]
// What the owner copied out of a record has years of its own ("Birth Year: 1850", "Immigration Year: 1885"), so there
// a "year" label counts only at the start of a line or a clause, or with the word itself ("Census Year: 1885")
const YEAR_IN_RECORD = [new RegExp(`(?:^\\s*|[;,.]\\s*|\\b(?:${CENSUS})\\s+)year:?\\s*${YEAR}\\b`, 'im'), ...YEAR_BY_WORD]
/** The first year any of the patterns finds in a text */
function firstYear(patterns: RegExp[], text?: string): number | undefined {
  if (!text) return undefined
  for (const re of patterns) {
    const m = re.exec(text)
    if (m) return Number(m[1])
  }
  return undefined
}
const isCensus = (type: string) => CENSUS_WORD.test(type)
/** A fact that says where the person was living: a census or a residence */
const livedThere = (type: string) => isCensus(type) || /^residence/i.test(type)
/** Facts that date a move from one country to another */
const MOVE = /immigra|emigra|arriv|depart|passenger/i

/** The one year a text names, if it names exactly one */
function singleYear(text?: string): number | undefined {
  const years = new Set((text ?? '').match(/\b(1[5-9]\d\d|20\d\d)\b/g))
  return years.size === 1 ? Number([...years][0]) : undefined
}

/**
 * A person's own facts, those of the couples they were part of, and any census or residence shared with them:
 * RootsMagic records a household's census once, on one person, and shares it with the others who were there.
 */
export function eventsOf(t: TreeData, p: Person): TreeEvent[] {
  const ids = [...p.eventIds, ...p.spouseFamilyIds.flatMap((f) => t.families[f]?.eventIds ?? [])]
  return [...ids.flatMap((id) => (t.events[id] ? [t.events[id]] : [])), ...householdFacts(t, p)]
}

/**
 * The censuses and residences other people shared with a person: where their household was, by someone else's fact.
 * To show them, pass `hidden`: one that belongs to someone hidden as living is left out.
 */
export const householdFacts = (t: TreeData, p: Person, hidden?: (p: Person) => boolean): TreeEvent[] =>
  sharedFactsOf(t, p).flatMap(({ fact }) => (livedThere(fact.type) && !(hidden && factOwners(t, fact).some(hidden)) ? [fact] : []))

// A citation is read once however many people of a household it is cited for. Kept by the citation itself, so a
// tree that is replaced takes its readings with it.
const CITED_YEAR = new WeakMap<Citation, { census: boolean; year?: number }>()

export interface CensusRecord {
  year: number
  /** Where it was taken, when the fact says */
  country?: string
}

/**
 * The census years a tree has for a person. Trees record them three ways, and
 * all count: a Census fact (or a custom one such as "Census 1880"), a Residence
 * fact cited to a census, and any fact or the person themselves cited to a
 * census source, where the year comes from the source's title ("1900 United
 * States Federal Census") or the citation's own text.
 */
export function censusRecords(t: TreeData, p: Person, countryOf: CountryOf): CensusRecord[] {
  const out = new Map<string, CensusRecord>()
  const add = (year: number | undefined, country?: string) => {
    if (year !== undefined) out.set(`${year}|${country ?? ''}`, { year, country })
  }
  const citedYear = (citationId: number): { census: boolean; year?: number } => {
    const c = t.citations[citationId]
    const title = c ? t.sources[c.sourceId]?.name : undefined
    if (!c || !title || !CENSUS_WORD.test(title)) return { census: false }
    let cited = CITED_YEAR.get(c)
    if (!cited) {
      // The title, then the page reference, which is about the census, then what was copied out of the record, which is about the people in it
      cited = { census: true, year: singleYear(title) ?? firstYear(YEAR_IN_TEXT, c.page) ?? firstYear(YEAR_IN_RECORD, c.text) }
      CITED_YEAR.set(c, cited)
    }
    return cited
  }
  for (const e of eventsOf(t, p)) {
    const censusFact = isCensus(e.type)
    const household = livedThere(e.type)
    const country = household ? countryOf(e.placeId) : undefined
    if (censusFact) add(e.date.year ?? singleYear(e.type) ?? singleYear(e.details), country)
    for (const id of e.citationIds) {
      const cited = citedYear(id)
      if (cited.census) add(cited.year ?? (household ? e.date.year : undefined), country)
    }
  }
  for (const id of p.citationIds) add(citedYear(id).year)
  return [...out.values()].sort((a, b) => a.year - b.year)
}

/** When the tree shows a person alive for certain, and when they may have been, as fractional years */
function lifeBounds(t: TreeData, p: Person) {
  const b = birthDate(t, p)
  const d = deathDate(t, p)
  const seen = [
    ...eventsOf(t, p)
      .filter((e) => !datedAfterDeath(e.type))
      .map((e) => e.date.year),
    ...birthChildrenOf(t, p.id).map((c) => birthYear(t, c)),
  ].filter((y): y is number => y !== undefined)
  const firstSeen = seen.length ? Math.min(...seen) : undefined
  const lastSeen = seen.length ? Math.max(...seen) : undefined
  const anchor = b?.year ?? firstSeen
  const certainFrom = latest(b) ?? (firstSeen !== undefined ? firstSeen + 1 : undefined)
  const certainTo = earliest(d) ?? lastSeen
  let possibleFrom = earliest(b) ?? firstSeen
  // With no death recorded, the tree only suggests the years soon after its last sign of the person
  let possibleTo = latest(d) ?? (lastSeen !== undefined ? lastSeen + 25 : b?.year !== undefined ? b.year + 25 : undefined)
  // "Before 1850" and "after 1900" leave one side open; nobody is carried further than a long life
  if (possibleTo !== undefined && anchor !== undefined) possibleTo = Math.min(possibleTo, anchor + 100)
  if (possibleFrom !== undefined && possibleTo !== undefined) possibleFrom = Math.max(possibleFrom, possibleTo - 110)
  return { certainFrom, certainTo, possibleFrom, possibleTo }
}

interface Placed {
  at: number
  country: string
  move: boolean
}

/**
 * Whether the tree places a person in a country at a moment: by the last place
 * before it and the first after. Between two countries the move could have come
 * at any time, unless a fact within a year of the moment, or an arrival, dates it.
 */
function whereAt(placed: Placed[], moment: number, country: string): 'here' | 'away' | 'unsure' | 'unknown' {
  let before: Placed | undefined
  let after: Placed | undefined
  for (const e of placed) {
    if (e.at <= moment) before = e
    else {
      after = e
      break
    }
  }
  const one = before ?? after
  if (!one) return 'unknown'
  if (!before || !after || before.country === after.country) return one.country === country ? 'here' : 'away'
  const decided = moment - before.at <= 1 || after.move ? before : after.at - moment <= 1 ? after : undefined
  if (decided) return decided.country === country ? 'here' : 'away'
  return before.country !== country && after.country !== country ? 'away' : 'unsure'
}

export interface CensusRow {
  person: Person
  born?: number
  died?: number
  /** One status per year of the grid */
  cells: CensusStatus[]
  /** Censuses the tree has for the person outside this grid: another country's, or a state or local one */
  other: string[]
  found: number
  missing: number
}

export interface CensusGrid {
  schedule: CensusSchedule
  years: number[]
  rows: CensusRow[]
  totals: Record<CensusStatus, number>
}

/**
 * The grid for one country's censuses. People with no census of that country
 * to show are left out, and so are years before or after everyone listed.
 */
export function censusGrid(t: TreeData, schedule: CensusSchedule, people: readonly Person[], countryOf: CountryOf): CensusGrid {
  const { country } = schedule
  const all: CensusRow[] = []
  for (const person of people) {
    const records = censusRecords(t, person, countryOf)
    const life = lifeBounds(t, person)
    const placed = eventsOf(t, person)
      // An ordinance or a memorial is dated where it was held, not where the person was. Their death and burial do say.
      .filter((e) => !datedAfterDeath(e.type) || e.id === person.deathEventId || e.id === person.burialEventId)
      .flatMap((e) => {
        const c = countryOf(e.placeId)
        return c && e.date.sort !== undefined ? [{ at: e.date.sort, country: c, move: MOVE.test(e.type) }] : []
      })
      .sort((a, b) => a.at - b.at)
    const used = new Set<CensusRecord>()
    const cells = schedule.years.map((year): CensusStatus => {
      const taken = takenIn(schedule, year)
      const moment = year + 0.5
      const where = whereAt(placed, moment, country)
      // Several countries counted in the same years, so a census that does not say where it was taken
      // belongs to this country only if the person is not known to have been somewhere else
      const hits = records.filter((r) => taken.includes(r.year) && (r.country === country || (r.country === undefined && where !== 'away')))
      if (hits.length) {
        for (const h of hits) used.add(h)
        return 'found'
      }
      // Counts were taken at different times of year, so a birth or death in the census year itself is only a maybe
      const within = (from?: number, to?: number) => from !== undefined && to !== undefined && from <= moment && moment <= to
      const certain = within(life.certainFrom, life.certainTo)
      if (!certain && !within(life.possibleFrom, life.possibleTo)) return 'none'
      if (where === 'away') return 'none'
      if (certain && where === 'here') {
        if (schedule.lost?.[year]) return 'lost'
        // Where only the head of the household was named, anyone but a grown man may simply not be in it by name
        const born = birthYear(t, person)
        const namedForSure = year >= (schedule.headsOnlyBefore ?? 0) || (person.sex === 'M' && born !== undefined && year - born >= 21)
        return namedForSure ? 'missing' : 'maybe'
      }
      if (schedule.lost?.[year] || (!certain && where === 'unknown')) return 'none'
      return 'maybe'
    })
    const other = [...new Set(records.filter((r) => !used.has(r)).map((r) => (r.country && r.country !== country ? `${r.year} (${r.country})` : String(r.year))))]
    if (cells.every((c) => c === 'none')) continue
    all.push({
      person,
      born: birthYear(t, person),
      died: deathYear(t, person),
      cells,
      other,
      found: cells.filter((c) => c === 'found').length,
      missing: cells.filter((c) => c === 'missing').length,
    })
  }
  const keep = schedule.years.map((_, i) => all.some((r) => r.cells[i] !== 'none'))
  const rows = all.map((r) => ({ ...r, cells: r.cells.filter((_, i) => keep[i]) }))
  const totals: Record<CensusStatus, number> = { found: 0, missing: 0, maybe: 0, lost: 0, none: 0 }
  for (const r of rows) for (const c of r.cells) totals[c]++
  return { schedule, years: schedule.years.filter((_, i) => keep[i]), rows, totals }
}

/** The countries with a census list that this tree has places in, the most used first. */
export function censusCountries(t: TreeData, countryOf: CountryOf): CensusSchedule[] {
  const uses = new Map<string, number>()
  for (const e of Object.values(t.events)) {
    const c = countryOf(e.placeId)
    if (c) uses.set(c, (uses.get(c) ?? 0) + 1)
  }
  return CENSUS_SCHEDULES.filter((s) => uses.has(s.country)).sort((a, b) => uses.get(b.country)! - uses.get(a.country)!)
}

/** The grid as a spreadsheet, header first. A file cannot carry the colours, so each cell says its status in words. */
export function censusTable(grid: CensusGrid, nameOf: (p: Person) => string): unknown[][] {
  return [
    ['Person ID', 'Person', 'Born', 'Died', ...grid.years, 'Other censuses', 'Found', 'To find'],
    ...grid.rows.map((r) => [r.person.id, nameOf(r.person), r.born, r.died, ...r.cells.map((c) => (c === 'none' ? '' : CENSUS_WORDS[c])), r.other.join('; '), r.found, r.missing]),
  ]
}

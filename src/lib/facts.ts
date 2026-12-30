import type { GDate, Person, Proof, TreeData } from './model'
import { birthYear, deathYear, factOwners, sharedNames } from './tree'
import { sortedAs } from './rmdate'
import { fold, wordMatcher } from './search'

// The tree's facts as flat rows: what the Facts page lists and exports. A
// RootsMagic "fact" is an event here (`TreeEvent`), owned by a person or by a
// family, and its type is whatever the tree calls it, custom fact types included.

export const PROOF_LABEL: Record<Proof, string> = { proven: 'Proven', disproven: 'Disproven', disputed: 'Disputed', proposed: 'Proposed' }

export interface FactRow {
  eventId: number
  type: string
  /** The person the fact belongs to, or the first partner of a family fact */
  personId?: number
  person: string
  /** The other partner of a family fact */
  partnerId?: number
  partner: string
  /** Birth and death years of `person` */
  born?: number
  died?: number
  date: string
  year?: number
  /** Where the fact sorts, as one number: YYYYMMDD with 00 for a part that is not known, so any spreadsheet sorts it. RootsMagic's sort date when the owner set one, else the date. */
  sortDate?: number
  place: string
  site: string
  details: string
  /** Who else takes part in the fact and as what: "Ruth Lee (Witness); Agnes Boyle (Boarder)" */
  shared: string
  sources: number
  note: string
  /** What the owner concluded about the fact in RootsMagic. A disproven fact is not a row at all. */
  proof?: Proof
  /** Marked private in RootsMagic, so the owner can see what a pack would leave out */
  private: boolean
  /** Someone in it is hidden as living: only the fact type and "Living person" are given */
  masked: boolean
}

export interface FactFilter {
  /** One fact type, or every type when left out */
  type?: string
  /** Only facts of these people. A family fact counts when either partner is among them, and a shared fact when anyone it is shared with is. */
  only?: ReadonlySet<number>
  isHidden: (p?: Person) => boolean
}

/** Fact types in the tree with how many facts each has, most used first. */
export function factTypes(t: TreeData): { type: string; count: number }[] {
  const counts = new Map<string, number>()
  for (const e of Object.values(t.events)) counts.set(e.type, (counts.get(e.type) ?? 0) + 1)
  return [...counts].map(([type, count]) => ({ type, count })).sort((a, b) => b.count - a.count || a.type.localeCompare(b.type))
}

/** A date as one number, YYYYMMDD with 00 for a part that is not known */
export function sortDate(d: Pick<GDate, 'year' | 'month' | 'day'>): number | undefined {
  return d.year === undefined ? undefined : d.year * 10000 + (d.month ?? 0) * 100 + (d.day ?? 0)
}

/** One row per fact, ordered by fact type, then date (undated last), then name. */
export function factRows(t: TreeData, { type, only, isHidden }: FactFilter): FactRow[] {
  const rows: FactRow[] = []
  for (const e of Object.values(t.events)) {
    if (type !== undefined && e.type !== type) continue
    const [a, b] = factOwners(t, e)
    // A fact counts for the people it is shared with too: a household's census is on one of them
    const takesPart = (id?: number) => id !== undefined && !!only?.has(id)
    if (only && !takesPart(a?.id) && !takesPart(b?.id) && !e.shared?.some((s) => takesPart(s.personId))) continue
    const masked = isHidden(a) || isHidden(b)
    const name = (p?: Person) => (!p ? '' : isHidden(p) ? 'Living person' : p.fullName)
    rows.push({
      eventId: e.id,
      type: e.type,
      personId: a && !isHidden(a) ? a.id : undefined,
      person: name(a),
      partnerId: b && !isHidden(b) ? b.id : undefined,
      partner: name(b),
      born: a && !isHidden(a) ? birthYear(t, a) : undefined,
      died: a && !isHidden(a) ? deathYear(t, a) : undefined,
      date: masked ? '' : e.date.display,
      year: masked ? undefined : e.date.year,
      // Where RootsMagic sorts the fact, when its owner set that apart from the date
      // A quarter date names no month, so it is placed as RootsMagic places it: at the start of its quarter
      sortDate: masked ? undefined : sortDate(e.sortDate ?? sortedAs(e.date)),
      place: masked ? '' : ((e.placeId !== undefined ? t.places[e.placeId]?.name : '') ?? ''),
      site: masked ? '' : (e.site ?? ''),
      details: masked ? '' : e.details,
      shared: masked ? '' : sharedNames(t, e, name).join('; '),
      sources: masked ? 0 : e.citationIds.length,
      note: masked ? '' : e.note,
      proof: masked ? undefined : e.proof,
      private: !masked && !!e.private,
      masked,
    })
  }
  return rows.sort((x, y) => x.type.localeCompare(y.type) || (x.sortDate ?? Infinity) - (y.sortDate ?? Infinity) || x.person.localeCompare(y.person) || x.eventId - y.eventId)
}

// Kept while the rows are, so that only the first letter of a search pays for a large tree
const foldedRows = new WeakMap<FactRow, string>()
function foldedRow(r: FactRow) {
  let text = foldedRows.get(r)
  if (text === undefined) foldedRows.set(r, (text = fold([r.type, r.person, r.partner, r.date, r.site, r.place, r.details, r.shared].join(' '))))
  return text
}

/** The rows in which every word of a search is found, in what the list shows of them */
export function searchFacts(rows: FactRow[], query: string): FactRow[] {
  if (!query.trim()) return rows
  const hasWords = wordMatcher(query)
  return rows.filter((r) => hasWords(foldedRow(r)))
}

/** The rows as a spreadsheet, header first. Notes can be long or private, so they are a column only when asked for. */
export function factTable(rows: readonly FactRow[], { notes = false }: { notes?: boolean } = {}): unknown[][] {
  const header = ['Fact type', 'Person ID', 'Person', 'Partner ID', 'Partner', 'Born', 'Died', 'Date', 'Year', 'Sort date', 'Place', 'Place details', 'Description', 'Shared with', 'Sources', 'Proof', 'Private']
  return [
    notes ? [...header, 'Note'] : header,
    ...rows.map((r) => {
      const row = [r.type, r.personId, r.person, r.partnerId, r.partner, r.born, r.died, r.date, r.year, r.sortDate, r.place, r.site, r.details, r.shared, r.masked ? '' : r.sources, r.proof ? PROOF_LABEL[r.proof] : '', r.private ? 'Yes' : '']
      return notes ? [...row, r.note] : row
    }),
  ]
}

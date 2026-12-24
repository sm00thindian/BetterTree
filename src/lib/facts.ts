import type { GDate, Person, TreeData, TreeEvent } from './model'
import { birthYear, deathYear } from './tree'

// The tree's facts as flat rows: what the Facts page lists and exports. A
// RootsMagic "fact" is an event here (`TreeEvent`), owned by a person or by a
// family, and its type is whatever the tree calls it, custom fact types included.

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
  /** The date as one number, YYYYMMDD with 00 for a part that is not known, so any spreadsheet sorts it */
  sortDate?: number
  place: string
  site: string
  details: string
  sources: number
  note: string
  /** Someone in it is hidden as living: only the fact type and "Living person" are given */
  masked: boolean
}

export interface FactFilter {
  /** One fact type, or every type when left out */
  type?: string
  /** Only facts of these people. A family fact counts when either partner is among them. */
  only?: ReadonlySet<number>
  isHidden: (p?: Person) => boolean
}

/** Fact types in the tree with how many facts each has, most used first. */
export function factTypes(t: TreeData): { type: string; count: number }[] {
  const counts = new Map<string, number>()
  for (const e of Object.values(t.events)) counts.set(e.type, (counts.get(e.type) ?? 0) + 1)
  return [...counts].map(([type, count]) => ({ type, count })).sort((a, b) => b.count - a.count || a.type.localeCompare(b.type))
}

export function sortDate(d: GDate): number | undefined {
  return d.year === undefined ? undefined : d.year * 10000 + (d.month ?? 0) * 100 + (d.day ?? 0)
}

function owners(t: TreeData, e: TreeEvent): Person[] {
  if (e.ownerType === 'person') return t.people[e.ownerId] ? [t.people[e.ownerId]] : []
  const f = t.families[e.ownerId]
  return [f?.fatherId, f?.motherId].flatMap((id) => (id !== undefined && t.people[id] ? [t.people[id]] : []))
}

/** One row per fact, ordered by fact type, then date (undated last), then name. */
export function factRows(t: TreeData, { type, only, isHidden }: FactFilter): FactRow[] {
  const rows: FactRow[] = []
  for (const e of Object.values(t.events)) {
    if (type !== undefined && e.type !== type) continue
    const [a, b] = owners(t, e)
    if (only && !(a && only.has(a.id)) && !(b && only.has(b.id))) continue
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
      sortDate: masked ? undefined : sortDate(e.date),
      place: masked ? '' : ((e.placeId !== undefined ? t.places[e.placeId]?.name : '') ?? ''),
      site: masked ? '' : (e.site ?? ''),
      details: masked ? '' : e.details,
      sources: masked ? 0 : e.citationIds.length,
      note: masked ? '' : e.note,
      masked,
    })
  }
  return rows.sort((x, y) => x.type.localeCompare(y.type) || (x.sortDate ?? Infinity) - (y.sortDate ?? Infinity) || x.person.localeCompare(y.person) || x.eventId - y.eventId)
}

/** The rows as a spreadsheet, header first. Notes can be long or private, so they are a column only when asked for. */
export function factTable(rows: readonly FactRow[], { notes = false }: { notes?: boolean } = {}): unknown[][] {
  const header = ['Fact type', 'Person ID', 'Person', 'Partner ID', 'Partner', 'Born', 'Died', 'Date', 'Year', 'Sort date', 'Place', 'Place details', 'Description', 'Sources']
  return [
    notes ? [...header, 'Note'] : header,
    ...rows.map((r) => {
      const row = [r.type, r.personId, r.person, r.partnerId, r.partner, r.born, r.died, r.date, r.year, r.sortDate, r.place, r.site, r.details, r.masked ? '' : r.sources]
      return notes ? [...row, r.note] : row
    }),
  ]
}

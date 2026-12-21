import type { Person, TreeData } from './model'
import { parseDetailPairs } from './text'

// Cultural heritage as the tree records it. Nothing here guesses a person's
// identity from a name, a place or DNA: a group comes from a fact someone
// entered, or (shown apart, and only when the viewer asks) from being named in
// a record that only lists members of a nation.

/** Fact names, built-in or custom, whose value is a cultural group */
const GROUP_FACT = /^(ethnicity|ethnic (origin|group)|tribe|tribal (affiliation|enrollment|enrolment|membership)|band|first nation|nation|indigenous nation|cultural (group|identity|heritage)|heritage|origin)$/i
/** Facts shown as recorded but never counted: a clerk's label or a fraction, not a group */
const OTHER_FACT = /^(race|colou?r|nationality|clan|degree of (indian )?blood|blood( quantum| degree)?|indian blood)$/i
const EMPTY = /^(none|unknown|n\/?a|-|\?)$/i

export interface RecordedFact {
  /** The fact or field name as the tree spells it, e.g. "Tribe" */
  label: string
  value: string
  /** Counted as a cultural group (Ethnicity, Tribe, …) rather than only shown */
  group: boolean
}

const clean = (s: string) => s.replace(/\s+/g, ' ').trim()

/** Heritage facts on a person: dedicated facts (custom ones included) and "Label: value" text in any fact's description. */
export function recordedHeritage(t: TreeData, p: Person): RecordedFact[] {
  const out: RecordedFact[] = []
  const seen = new Set<string>()
  const add = (label: string, raw: string) => {
    const value = clean(raw)
    const group = GROUP_FACT.test(label)
    if (!value || EMPTY.test(value) || (!group && !OTHER_FACT.test(label))) return
    const k = `${label}|${value}`.toLowerCase()
    if (seen.has(k)) return
    seen.add(k)
    out.push({ label, value, group })
  }
  for (const id of p.eventIds) {
    const e = t.events[id]
    if (!e) continue
    const pairs = Object.entries(parseDetailPairs(e.details)).filter(([k]) => GROUP_FACT.test(k) || OTHER_FACT.test(k))
    for (const [k, v] of pairs) add(k, v)
    // A "Tribe" fact's description is its value, unless it is already written as "Tribe: …"
    if (!pairs.length) add(clean(e.type), e.details)
  }
  return out
}

/** The cultural groups recorded for a person, spelled as first written. */
export function personGroups(t: TreeData, p: Person): string[] {
  const out = new Map<string, string>()
  for (const f of recordedHeritage(t, p)) if (f.group && !out.has(f.value.toLowerCase())) out.set(f.value.toLowerCase(), f.value)
  return [...out.values()]
}

// Record collections that list only members of Indigenous nations: census and
// annuity rolls, treaty schedules, enrollment and scrip records.
const INDIGENOUS_RECORD =
  /\b(indian (census(es)?|rolls?|agency|agencies|affairs|schools?|claims?|annuit(y|ies)|tribes?|reservations?|reserves?|bands?)|native american|first nations?|aboriginal|half[- ]?breeds?|mixed[- ]?bloods?|m[ée]tis|dawes|durant roll|guion miller|baker roll|eastern cherokee|treaty with the|annuity (pay ?)?rolls?|band (lists?|membership)|tribal (rolls?|census|enrollment)|bureau of indian)\b/i
// Nations as record titles name them. The record's own word is kept: "Chippewa" stays "Chippewa".
const NATIONS =
  /\b(chippewa|ojibwa|ojibwe|ojibway|anishinaabe|ottawa|odawa|potawatomi|pottawatomie|menominee|ho-chunk|winnebago|sioux|dakota|lakota|nakota|cherokee|creek|muscogee|choctaw|chickasaw|seminole|osage|kiowa|comanche|apache|navajo|hopi|shoshone|blackfeet|blackfoot|crow|cheyenne|arapaho|pawnee|omaha|ponca|kickapoo|shawnee|delaware|lenape|miami|wyandot|wyandotte|wendat|huron|mohawk|oneida|onondaga|cayuga|seneca|tuscarora|haudenosaunee|iroquois|mi'?kmaq|micmac|maliseet|abenaki|innu|montagnais|cree|inuit|m[ée]tis|nez perce|yakama|salish|tlingit|haida|mohegan|pequot|narragansett|wampanoag|lumbee|catawba|meskwaki|sac|fox|stockbridge|munsee|quapaw|caddo|wichita|ute|paiute|klamath|modoc)s?\b/gi

export const NATION_NOT_NAMED = 'Indigenous, nation not named'

/** For a source title: undefined if it is not an Indigenous record, else the nations it names (possibly none). */
export function indigenousRecordNations(title: string): string[] | undefined {
  if (!INDIGENOUS_RECORD.test(title)) return undefined
  const names = new Map<string, string>()
  for (const m of title.matchAll(NATIONS)) {
    const word = m[1]
    const name = word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
    names.set(name.toLowerCase(), name)
  }
  return [...names.values()]
}

export interface RecordEvidence {
  sourceIds: number[]
  /** Nations the records name, or NATION_NOT_NAMED */
  groups: string[]
}

/** The Indigenous records a person is cited in, directly or through their own events. */
export function personRecordEvidence(t: TreeData, p: Person, nationsOf = (sourceId: number) => (t.sources[sourceId] ? indigenousRecordNations(t.sources[sourceId].name) : undefined)): RecordEvidence | undefined {
  const sources = new Set<number>()
  const groups = new Set<string>()
  for (const cid of [...p.citationIds, ...p.eventIds.flatMap((e) => t.events[e]?.citationIds ?? [])]) {
    const c = t.citations[cid]
    const nations = c && nationsOf(c.sourceId)
    if (!nations) continue
    sources.add(c.sourceId)
    for (const n of nations) groups.add(n)
  }
  return sources.size ? { sourceIds: [...sources], groups: groups.size ? [...groups] : [NATION_NOT_NAMED] } : undefined
}

/** Everyone cited in a record of an Indigenous nation, by person id. */
export function recordEvidence(t: TreeData): Map<number, RecordEvidence> {
  const bySource = new Map<number, string[] | undefined>()
  const nationsOf = (sourceId: number) => {
    if (!bySource.has(sourceId)) bySource.set(sourceId, t.sources[sourceId] ? indigenousRecordNations(t.sources[sourceId].name) : undefined)
    return bySource.get(sourceId)
  }
  const out = new Map<number, RecordEvidence>()
  for (const p of Object.values(t.people)) {
    const ev = personRecordEvidence(t, p, nationsOf)
    if (ev) out.set(p.id, ev)
  }
  return out
}

/** What a person contributes to a line: one or more names, and whether they come from records rather than a recorded fact. */
export interface Origin {
  names: string[]
  fromRecords?: boolean
}

export interface Share {
  name: string
  value: number
  fromRecords?: boolean
  /** The remainder no one on the line accounts for */
  unknown?: boolean
  /** Ancestors whose origin produced this share */
  people: number[]
}

/**
 * Split `rootId`'s ancestry into shares, weighting each line ½ per generation.
 * Each line is credited to its most distant ancestor with an origin; past them,
 * the nearest origin below on the same line stands in. With `inheritRoot`,
 * the root's own origin stands in for lines with nothing recorded.
 */
export function lineShares(t: TreeData, rootId: number, own: (p: Person) => Origin | undefined, opts: { inheritRoot: boolean; unknown: string }): Share[] {
  type Held = { origin: Origin; by: number }
  const weights = new Map<string, { share: Share; w: number; people: Set<number> }>()
  let unknown = 0
  const credit = (held: Held | undefined, w: number) => {
    if (!held) return void (unknown += w)
    const part = w / held.origin.names.length
    for (const name of held.origin.names) {
      const k = `${held.origin.fromRecords ? 'r' : 'g'}|${name}`
      const entry = weights.get(k) ?? { share: { name, value: 0, fromRecords: held.origin.fromRecords || undefined, people: [] }, w: 0, people: new Set() }
      entry.w += part
      entry.people.add(held.by)
      weights.set(k, entry)
    }
  }
  const originOf = (p: Person): Held | undefined => {
    const o = own(p)
    return o?.names.length ? { origin: o, by: p.id } : undefined
  }
  const walk = (pid: number, gen: number, seen: Set<number>, inherited: Held | undefined) => {
    const p = t.people[pid]
    const w = 1 / 2 ** gen
    if (!p || seen.has(pid) || gen > 40) return credit(inherited, w)
    const held = originOf(p) ?? inherited
    const next = new Set(seen).add(pid)
    const fam = t.families[p.parentFamilyIds[0]]
    for (const par of [fam?.fatherId, fam?.motherId]) {
      if (par && t.people[par]) walk(par, gen + 1, next, held)
      else credit(held, w / 2)
    }
  }
  const root = t.people[rootId]
  if (!root) return []
  const rootHeld = opts.inheritRoot ? originOf(root) : undefined
  const fam = t.families[root.parentFamilyIds[0]]
  for (const par of [fam?.fatherId, fam?.motherId]) {
    if (par && t.people[par]) walk(par, 1, new Set([rootId]), rootHeld)
    else credit(undefined, 0.5)
  }
  const pct = (w: number) => Math.round(w * 1000) / 10
  const out: Share[] = [...weights.values()].map((e) => ({ ...e.share, value: pct(e.w), people: [...e.people] }))
  out.sort((a, b) => b.value - a.value || Number(!!a.fromRecords) - Number(!!b.fromRecords))
  if (unknown > 0.0005) out.push({ name: opts.unknown, value: pct(unknown), unknown: true, people: [] })
  return out
}

/**
 * Cultural groups across `rootId`'s ancestry. Only recorded groups count,
 * unless `withRecords` is set: then ancestors with no recorded group but named
 * in Indigenous records count too, marked `fromRecords`. The root's own group
 * is never pushed up onto their ancestors.
 */
export function groupShares(t: TreeData, rootId: number, opts: { hidden?: (p: Person) => boolean; withRecords?: boolean; evidence?: Map<number, RecordEvidence> } = {}) {
  const evidence = opts.withRecords ? (opts.evidence ?? recordEvidence(t)) : undefined
  return lineShares(
    t,
    rootId,
    (p) => {
      if (opts.hidden?.(p)) return undefined
      const groups = personGroups(t, p)
      if (groups.length) return { names: groups }
      const ev = evidence?.get(p.id)
      return ev ? { names: ev.groups, fromRecords: true } : undefined
    },
    { inheritRoot: false, unknown: 'Not recorded' },
  )
}

// Places that are, or were, Indigenous land, recognized by name. This says
// something about the place only: settlers lived in some of these too, so it
// is never used to decide who a person was.
const INDIGENOUS_LAND: [RegExp, string][] = [
  [/\bindian territory\b/i, 'Indian Territory: land set aside for nations removed from the East, made part of Oklahoma in 1907'],
  [/\bunceded\b/i, 'Unceded Indigenous territory'],
  [/\b(wikwemikong|wiikwemkoong)\b/i, 'Wiikwemkoong Unceded Territory, an Anishinaabe community on Manitoulin Island'],
  [/\bbay mills\b/i, 'Bay Mills Indian Community, an Ojibwe reservation'],
  [/\b(garden river|batchewana|walpole island|kahnawake|caughnawaga|akwesasne|kanesatake|tyendinaga|wendake|mashteuiatsh|kitigan zibi|six nations of the grand river)\b/i, 'A First Nation community'],
  [/\bindian reserve\b|\breserve (no\.?|number) ?\d+|\bI\.? ?R\.? ?(no\.? ?)?\d+\b|\bfirst nations?\b/i, 'A First Nations reserve'],
  [/\b(indian )?reservation\b|\brancheria\b/i, 'A reservation'],
]

/** What makes a place Indigenous land, if its name says so. */
export function indigenousLand(placeName: string): string | undefined {
  if (/\bmilitary reservation\b/i.test(placeName)) return undefined
  return INDIGENOUS_LAND.find(([re]) => re.test(placeName))?.[1]
}

/** Marks an Indigenous connection in `heritageConnections` */
export const INDIGENOUS = 'indigenous'
const INDIGENOUS_FACT = /^(tribe|tribal .+|band|first nation|indigenous nation)$/i
const INDIGENOUS_WORDS = /\b(indigenous|native american|american indian|first nations?|aboriginal|m[ée]tis|inuit)\b/i
const NATION = new RegExp(NATIONS.source, 'i')

/**
 * Groups a person and their ancestors (up to `generations` back) are recorded
 * in, or named with in Indigenous records, lower-cased, plus INDIGENOUS when
 * any of them is Indigenous. Used to choose history that belongs to the
 * family's own communities.
 */
export function heritageConnections(t: TreeData, p: Person, generations = 3): Set<string> {
  const out = new Set<string>()
  let level = [p]
  const seen = new Set<number>()
  for (let gen = 0; gen <= generations && level.length; gen++) {
    const next: Person[] = []
    for (const q of level) {
      if (seen.has(q.id)) continue
      seen.add(q.id)
      for (const f of recordedHeritage(t, q)) {
        if (!f.group) continue
        out.add(f.value.toLowerCase())
        if (INDIGENOUS_FACT.test(f.label) || INDIGENOUS_WORDS.test(f.value) || NATION.test(f.value)) out.add(INDIGENOUS)
      }
      const ev = personRecordEvidence(t, q)
      if (ev) {
        out.add(INDIGENOUS)
        for (const g of ev.groups) out.add(g.toLowerCase())
      }
      const fam = t.families[q.parentFamilyIds[0]]
      for (const par of [fam?.fatherId, fam?.motherId]) if (par && t.people[par]) next.push(t.people[par])
    }
    level = next
  }
  return out
}

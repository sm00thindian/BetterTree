import type { GDate, ParentTie, Person, TreeData, TreeEvent } from './model'
import { SAMPLE_TREE_ID } from './storage'

// Graph helpers over TreeData. All functions are pure and cheap enough to call
// from render; heavier derived data is memoized in state/TreeContext.

/** Ties that make someone a parent in the household without making their forebears the child's. Birth (no tie) and adoption carry the line. */
const NOT_A_LINE = new Set<ParentTie | undefined>(['step', 'foster', 'guardian'])

/** Adds a link to a person unless one by birth is already there: a birth tie wins when the two are in two families together */
function addLink<L extends { tie?: ParentTie }>(out: Map<number, L>, id: number, link: L) {
  const had = out.get(id)
  if (!had || (had.tie && !link.tie)) out.set(id, link)
}

export interface ParentLink {
  parent: Person
  side: 'father' | 'mother'
  /** Unset for a parent by birth */
  tie?: ParentTie
  familyId: number
}

/** Everyone recorded as a parent, once each, with how the child is tied to them */
export function parentLinks(t: TreeData, pid: number): ParentLink[] {
  const out = new Map<number, ParentLink>()
  for (const fid of t.people[pid]?.parentFamilyIds ?? []) {
    const f = t.families[fid]
    for (const side of ['father', 'mother'] as const) {
      const parent = t.people[(side === 'father' ? f?.fatherId : f?.motherId) ?? 0]
      if (!parent) continue
      addLink(out, parent.id, { parent, side, tie: f.ties?.[pid]?.[side], familyId: fid })
    }
  }
  return [...out.values()]
}

/**
 * The father and mother a person's ancestry runs through: the parents by birth where the tree has either of
 * them, otherwise the couple who adopted them. A birth parent is never paired with an adoptive parent from
 * another family, and a step-parent, foster parent or guardian is never one, so their forebears are not counted as the child's.
 */
export function lineParents(t: TreeData, pid: number): { father?: Person; mother?: Person } {
  const links = parentLinks(t, pid).filter((l) => !NOT_A_LINE.has(l.tie))
  const byBirth = links.filter((l) => !l.tie)
  // With no birth parent at all, the line is the first family that took the child as their own
  const familyId = (byBirth[0] ?? links[0])?.familyId
  const pick = (side: ParentLink['side']) =>
    (byBirth.find((l) => l.side === side) ?? links.find((l) => l.side === side && l.familyId === familyId))?.parent
  return { father: pick('father'), mother: pick('mother') }
}

/** The parent a child has beside this one: who adopted them with this parent, or the other parent their line runs through */
export function otherParent(t: TreeData, childId: number, parentId: number): Person | undefined {
  const links = parentLinks(t, childId)
  const link = links.find((l) => l.parent.id === parentId)
  if (link?.tie) return links.find((l) => l.familyId === link.familyId && l !== link)?.parent
  const { father, mother } = lineParents(t, childId)
  return father?.id === parentId ? mother : father
}

export function fatherOf(t: TreeData, pid: number): Person | undefined {
  return lineParents(t, pid).father
}

export function motherOf(t: TreeData, pid: number): Person | undefined {
  return lineParents(t, pid).mother
}

export function spousesOf(t: TreeData, pid: number): { spouse?: Person; familyId: number }[] {
  const p = t.people[pid]
  if (!p) return []
  return p.spouseFamilyIds.map((fid) => {
    const f = t.families[fid]
    const sid = f.fatherId === pid ? f.motherId : f.fatherId
    return { spouse: sid ? t.people[sid] : undefined, familyId: fid }
  })
}

export interface ChildLink {
  child: Person
  /** Unset for a child by birth */
  tie?: ParentTie
}

/** A person's children, once each, with how each is tied to them */
export function childLinks(t: TreeData, pid: number): ChildLink[] {
  const out = new Map<number, ChildLink>()
  for (const fid of t.people[pid]?.spouseFamilyIds ?? []) {
    const f = t.families[fid]
    const side = f?.fatherId === pid ? 'father' : 'mother'
    for (const cid of f?.childIds ?? []) {
      const child = t.people[cid]
      if (child) addLink(out, cid, { child, tie: f.ties?.[cid]?.[side] })
    }
  }
  return [...out.values()]
}

export function childrenOf(t: TreeData, pid: number): Person[] {
  return childLinks(t, pid).map((l) => l.child)
}

/** Children by birth: the ones whose birth says something about when this parent was alive and how old they were */
export function birthChildrenOf(t: TreeData, pid: number): Person[] {
  return childLinks(t, pid).filter((l) => !l.tie).map((l) => l.child)
}

/** Children a line of descent runs through: by birth or adoption, not a stepchild, foster child or ward */
export function lineChildrenOf(t: TreeData, pid: number): Person[] {
  return childLinks(t, pid).filter((l) => !NOT_A_LINE.has(l.tie)).map((l) => l.child)
}

export function siblingsOf(t: TreeData, pid: number): Person[] {
  const p = t.people[pid]
  if (!p) return []
  const seen = new Set<number>([pid])
  const out: Person[] = []
  for (const fid of p.parentFamilyIds)
    for (const cid of t.families[fid]?.childIds ?? [])
      if (!seen.has(cid) && t.people[cid]) {
        seen.add(cid)
        out.push(t.people[cid])
      }
  return out
}

/** The fact type that fills each of a person's vital-event slots */
export const VITAL_SLOT = { Birth: 'birthEventId', Death: 'deathEventId', Burial: 'burialEventId' } as const

/**
 * Every fact in the tree, the disproven ones with the rest. For showing, cleaning or removing facts only:
 * nothing is worked out from a disproven fact, so anything derived reads `events`.
 */
export const allFacts = (t: Pick<TreeData, 'events' | 'disproven'>): TreeEvent[] => [...Object.values(t.events), ...Object.values(t.disproven ?? {})]
/** A fact by its id, disproven or not */
export const factOf = (t: Pick<TreeData, 'events' | 'disproven'>, id: number): TreeEvent | undefined => t.events[id] ?? t.disproven?.[id]

/** Where a fact comes among the others: where RootsMagic sorts it when that differs from its date, else by its date */
export const factOrder = (e: TreeEvent): number | undefined => e.sortDate?.sort ?? e.date.sort

/** Whether shared facts were read into this tree: the importer has kept them since `IMPORT_RULES` 3, so an earlier copy has none, and a GEDCOM file has no agreed way to write them */
export const knowsShared = (t: Pick<TreeData, 'importRules' | 'program'>) => !t.program && (t.importRules ?? 0) >= 3

/** Someone an importer knows nothing of yet */
export const blankPerson = (id: number, sex: Person['sex']): Person => ({
  id,
  sex,
  given: '',
  surname: '',
  prefix: '',
  suffix: '',
  nickname: '',
  fullName: '(unnamed)',
  altNames: [],
  living: false,
  note: '',
  parentFamilyIds: [],
  spouseFamilyIds: [],
  eventIds: [],
  mediaIds: [],
  citationIds: [],
})

/** Programs and sites by the start of the name they write in a GEDCOM file, which can go on: “Ancestry.com Member Trees” */
const PROGRAMS = ['Ancestry', 'Family Tree Maker', 'RootsMagic', 'MyHeritage', 'Legacy', 'Gramps', 'Geni', 'Reunion', 'Heredis', 'MacFamilyTree', 'webtrees']

/** What to call the place the owner keeps the tree, where the viewer is told to change something there */
export function keptIn(t: Pick<TreeData, 'id' | 'program'>) {
  if (!t.program && t.id !== SAMPLE_TREE_ID) return 'RootsMagic'
  return PROGRAMS.find((name) => new RegExp(`^${name}\\b`, 'i').test(t.program ?? '')) ?? 'your family tree program'
}

/** The facts of other people that a person takes part in (RootsMagic's shared facts), each with the person's role in it */
export function sharedFactsOf(t: TreeData, p: Person): { fact: TreeEvent; role: string }[] {
  return (p.sharedEventIds ?? []).flatMap((id) => {
    const fact = t.events[id]
    const role = fact?.shared?.find((s) => s.personId === p.id)?.role
    return fact && role !== undefined ? [{ fact, role }] : []
  })
}

/** The father and mother of a family, whichever of them it has */
export function coupleOf(t: TreeData, familyId: number): number[] {
  const f = t.families[familyId]
  return [f?.fatherId, f?.motherId].filter((id) => id !== undefined)
}
/** The people a fact belongs to: its person, or the couple of a family fact */
export const factOwnerIds = (t: TreeData, e: TreeEvent): number[] => (e.ownerType === 'person' ? [e.ownerId] : coupleOf(t, e.ownerId))
export const factOwners = (t: TreeData, e: TreeEvent): Person[] => factOwnerIds(t, e).flatMap((id) => (t.people[id] ? [t.people[id]] : []))
/** Everyone in the tree a record of the fact would name: those it belongs to and those it is shared with */
export const factPeopleIds = (t: TreeData, e: TreeEvent): number[] => [...factOwnerIds(t, e), ...(e.shared ?? []).flatMap((s) => (s.personId !== undefined ? [s.personId] : []))]

/** Who a fact is shared with, each as "Ruth Lee (Witness)". `nameOf` names someone in the tree, so it can hide the living. */
export function sharedNames(t: TreeData, e: TreeEvent, nameOf: (p: Person) => string, exceptId?: number): string[] {
  return (e.shared ?? []).flatMap((s) => {
    if (s.personId !== undefined && s.personId === exceptId) return []
    const who = s.personId !== undefined ? t.people[s.personId] && nameOf(t.people[s.personId]) : s.name
    return who ? [`${who} (${s.role})`] : []
  })
}

export const birthOf = (t: Pick<TreeData, 'events'>, p: Person): TreeEvent | undefined =>
  p.birthEventId !== undefined ? t.events[p.birthEventId] : undefined
export const deathOf = (t: TreeData, p: Person): TreeEvent | undefined =>
  p.deathEventId !== undefined ? t.events[p.deathEventId] : undefined

/** The fact a birth date is read from: the birth, or a baptism or christening when the birth has no date */
export function birthFact(t: Pick<TreeData, 'events'>, p: Person): TreeEvent | undefined {
  const b = birthOf(t, p)
  if (b?.date.year !== undefined) return b
  return p.eventIds.map((id) => t.events[id]).find((e) => (e.type === 'Baptism' || e.type === 'Christen') && e.date.year !== undefined)
}

/** The fact a death date is read from: the death, or the burial when the death has no date */
export function deathFact(t: TreeData, p: Person): TreeEvent | undefined {
  const d = deathOf(t, p)
  if (d?.date.year !== undefined) return d
  const bur = p.burialEventId !== undefined ? t.events[p.burialEventId] : undefined
  return bur?.date.year !== undefined ? bur : undefined
}

export const birthDate = (t: TreeData, p: Person): GDate | undefined => birthFact(t, p)?.date
export const deathDate = (t: TreeData, p: Person): GDate | undefined => deathFact(t, p)?.date

export function birthYear(t: TreeData, p: Person) {
  return birthDate(t, p)?.year
}
export function deathYear(t: TreeData, p: Person) {
  return deathDate(t, p)?.year
}

export function lifespanLabel(t: TreeData, p: Person) {
  const b = birthYear(t, p)
  const d = deathYear(t, p)
  if (b === undefined && d === undefined) return p.living ? 'Living' : ''
  return `${b ?? '?'}–${d ?? (isLikelyLiving(t, p) ? '' : '?')}`
}

/**
 * Facts dated after a person's death as a matter of course: the death itself, the burial and the estate, and
 * the LDS ordinances performed for ancestors. Such a date is neither a mistake nor a sign the person was alive.
 * Custom fact types count by their wording ("Baptism (LDS)", "Funeral notice"). A will is not one: it is written in life.
 */
export const datedAfterDeath = (factType: string) =>
  /\b(death|burial|reburial|interment|cremation|funeral|obituar|probate|memorial|inquest|headstone|gravestone|lds\b|seal(ed|ing)? to\b)/i.test(factType)

/** Living flag, or born within the last 100 years with no death recorded. */
export function isLikelyLiving(t: TreeData, p: Person, now = new Date().getFullYear()) {
  if (p.living) return true
  if (deathDate(t, p) || p.deathEventId !== undefined) return false
  const b = birthYear(t, p)
  return b !== undefined && now - b < 100
}

/** Age at death in whole years (undefined if either date is missing). */
export function ageAtDeath(t: TreeData, p: Person): number | undefined {
  const b = birthDate(t, p)
  const d = deathDate(t, p)
  if (b?.sort === undefined || d?.sort === undefined) return undefined
  const age = Math.floor(d.sort - b.sort)
  return age >= 0 && age < 125 ? age : undefined
}

/**
 * Ancestors with generation numbers (1 = parents). Uses BFS, so pedigree collapse shows the shortest path.
 * This is kinship, so it is wider than `lineParents`: someone with birth and adoptive parents has both families
 * as kin, while a chart or a share of ancestry needs one father and one mother. A step-parent, foster parent or
 * guardian is in neither.
 */
export function ancestorsOf(t: TreeData, pid: number, maxGen = 50): Map<number, number> {
  const out = new Map<number, number>()
  let frontier = [pid]
  for (let gen = 1; gen <= maxGen && frontier.length; gen++) {
    const next: number[] = []
    for (const id of frontier)
      for (const { parent: par, tie } of parentLinks(t, id))
        if (!NOT_A_LINE.has(tie) && !out.has(par.id) && par.id !== pid) {
          out.set(par.id, gen)
          next.push(par.id)
        }
    frontier = next
  }
  return out
}

export function descendantsOf(t: TreeData, pid: number, maxGen = 50): Map<number, number> {
  const out = new Map<number, number>()
  let frontier = [pid]
  for (let gen = 1; gen <= maxGen && frontier.length; gen++) {
    const next: number[] = []
    for (const id of frontier)
      for (const c of lineChildrenOf(t, id))
        if (!out.has(c.id) && c.id !== pid) {
          out.set(c.id, gen)
          next.push(c.id)
        }
    frontier = next
  }
  return out
}

const ORDINAL = ['', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th', '11th', '12th']
const ordinal = (n: number) => ORDINAL[n] ?? `${n}th`
const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`)

function gendered(p: Person, m: string, f: string, u: string) {
  return p.sex === 'M' ? m : p.sex === 'F' ? f : u
}

const cap = (s: string) => s.replace(/^./, (c) => c.toUpperCase())

/** How each tie is worded: the heading over such parents on a person's page, and the parent and the child given "father" or "son" */
const TIE_WORDS: Record<ParentTie, { heading: string; parent: (word: string) => string; child: (word: string) => string }> = {
  adopted: { heading: 'Adoptive parents', parent: (w) => `Adoptive ${w}`, child: (w) => `Adopted ${w}` },
  step: { heading: 'Step-parents', parent: (w) => `Step${w}`, child: (w) => `Step${w}` },
  foster: { heading: 'Foster parents', parent: (w) => `Foster ${w}`, child: (w) => `Foster ${w}` },
  guardian: { heading: 'Guardians', parent: () => 'Guardian', child: () => 'Ward' },
  related: { heading: 'Parents (related)', parent: (w) => `${cap(w)} (related)`, child: (w) => `${cap(w)} (related)` },
  sealed: { heading: 'Parents (sealed)', parent: (w) => `${cap(w)} (sealed)`, child: (w) => `${cap(w)} (sealed)` },
}

/** What a parent is to the child: "Mother", "Stepfather", "Adoptive mother", "Guardian" */
export function parentWord({ parent, tie }: ParentLink) {
  const word = gendered(parent, 'father', 'mother', 'parent')
  return tie ? TIE_WORDS[tie].parent(word) : cap(word)
}

/** What a child is to the parent: "Daughter", "Stepson", "Adopted daughter", "Ward" */
export function childWord({ child, tie }: ChildLink) {
  const word = gendered(child, 'son', 'daughter', 'child')
  return tie ? TIE_WORDS[tie].child(word) : cap(word)
}

/** A person's parents under the headings their page shows them by: "Parents" for those by birth, then one per tie */
export function parentGroups(t: TreeData, pid: number): { heading: string; people: Person[] }[] {
  const links = parentLinks(t, pid)
  const group = (tie: ParentTie | undefined, heading: string) => ({ heading, people: links.filter((l) => l.tie === tie).map((l) => l.parent) })
  return [group(undefined, 'Parents'), ...(Object.keys(TIE_WORDS) as ParentTie[]).map((tie) => group(tie, TIE_WORDS[tie].heading))].filter((g) => g.people.length)
}

/** A step-parent, foster parent or guardian and their charge, who are family without being kin by descent */
function householdRelationship(t: TreeData, fromId: number, targetId: number): string | undefined {
  const up = parentLinks(t, fromId).find((l) => l.parent.id === targetId)
  if (up?.tie) return parentWord(up)
  const down = childLinks(t, fromId).find((l) => l.child.id === targetId)
  return down?.tie ? childWord(down) : undefined
}

function greats(n: number) {
  return n <= 0 ? '' : n === 1 ? 'great-' : `${ordinal(n)} great-`
}

/** How a relative by one marriage is worded, given what the blood relative is called */
export const spouseOfKin = (kin: string) => `Spouse of ${kin.toLowerCase()}`
export const kinOfSpouse = (kin: string) => `Spouse’s ${kin.toLowerCase()}`

/** Sorts shared ancestors nearest first: `ga` and `gb` are how many generations each of the two people is below one */
export const byNearest = (x: { ga: number; gb: number }, y: { ga: number; gb: number }) => x.ga + x.gb - (y.ga + y.gb) || x.ga - y.ga

export interface Relation {
  /** "2nd cousin once removed", "Spouse of great-grandfather" */
  name: string
  /** The two whose shared ancestry the name rests on: the pair themselves, or the spouse of one of them in their place */
  kin?: [number, number]
}

/**
 * How `targetId` is related to `fromId` ("Jane is your 2nd cousin once removed").
 * Blood relationships via the nearest common ancestor; falls back to spouse / in-law checks.
 */
export function relationOf(t: TreeData, fromId: number, targetId: number): Relation | undefined {
  if (fromId === targetId) return { name: 'Self' }
  const blood = bloodRelationship(t, fromId, targetId)
  if (blood) return { name: blood, kin: [fromId, targetId] }
  const household = householdRelationship(t, fromId, targetId)
  if (household) return { name: household }
  for (const s of spousesOf(t, fromId)) if (s.spouse?.id === targetId) return { name: 'Spouse' }
  // Spouse of a blood relative ("Spouse of great-grandfather")
  for (const { spouse } of spousesOf(t, targetId)) {
    const rel = spouse && bloodRelationship(t, fromId, spouse.id)
    if (rel) return { name: spouseOfKin(rel), kin: [fromId, spouse.id] }
  }
  // Blood relative of a spouse ("Spouse’s mother")
  for (const { spouse } of spousesOf(t, fromId)) {
    const rel = spouse && bloodRelationship(t, spouse.id, targetId)
    if (rel) return { name: kinOfSpouse(rel), kin: [spouse.id, targetId] }
  }
  return undefined
}

export const relationship = (t: TreeData, fromId: number, targetId: number): string | undefined => relationOf(t, fromId, targetId)?.name

function bloodRelationship(t: TreeData, fromId: number, targetId: number): string | undefined {
  if (fromId === targetId) return 'Self'
  const target = t.people[targetId]
  if (!target) return undefined
  const a = ancestorsOf(t, fromId)
  a.set(fromId, 0)
  const b = ancestorsOf(t, targetId)
  b.set(targetId, 0)

  let best: { ga: number; gb: number } | undefined
  for (const [id, ga] of a) {
    const gb = b.get(id)
    if (gb === undefined) continue
    if (!best || byNearest({ ga, gb }, best) < 0) best = { ga, gb }
  }
  return best && kinName(target, best.ga, best.gb)
}

/** What a relative is called who is `gb` generations below an ancestor the other person is `ga` below */
export function kinName(target: Person, ga: number, gb: number): string {
  if (gb === 0) {
    // target is an ancestor of `from`
    if (ga === 1) return gendered(target, 'Father', 'Mother', 'Parent')
    return cap(`${greats(ga - 2)}${gendered(target, 'grandfather', 'grandmother', 'grandparent')}`)
  }
  if (ga === 0) {
    if (gb === 1) return gendered(target, 'Son', 'Daughter', 'Child')
    return cap(`${greats(gb - 2)}${gendered(target, 'grandson', 'granddaughter', 'grandchild')}`)
  }
  if (ga === 1 && gb === 1) return gendered(target, 'Brother', 'Sister', 'Sibling')
  if (ga === 1) {
    const base = gendered(target, 'nephew', 'niece', 'nibling')
    return cap(`${gb === 2 ? '' : greats(gb - 3) + 'grand-'}${base}`)
  }
  if (gb === 1) {
    const base = gendered(target, 'uncle', 'aunt', 'parent’s sibling')
    return cap(`${ga === 2 ? '' : greats(ga - 3) + 'grand-'}${base}`)
  }
  const degree = Math.min(ga, gb) - 1
  const removed = Math.abs(ga - gb)
  return cap(`${ordinal(degree)} cousin${removed ? ` ${times(removed)} removed` : ''}`)
}

/** Simple ranked search across names, alt names and years. */
/** People matching every word, best first. Anyone `skip` names is left out before the list is cut to `limit`. */
export function searchPeople(t: TreeData, query: string, limit = 20, skip?: (p: Person) => boolean): Person[] {
  const q = query
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
  if (!q) return []
  const terms = q.split(/\s+/)
  const scored: { p: Person; score: number }[] = []
  for (const p of Object.values(t.people)) {
    const hay = `${p.fullName} ${[...p.altNames, ...(p.privateNames ?? [])].join(' ')} ${p.nickname} ${birthYear(t, p) ?? ''}`
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
    if (!terms.every((term) => hay.includes(term)) || skip?.(p)) continue
    let score = 0
    if (p.fullName.toLowerCase().startsWith(q)) score += 3
    if (p.surname.toLowerCase() === terms[terms.length - 1]) score += 2
    score -= p.fullName.length / 100
    scored.push({ p, score })
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, limit).map((s) => s.p)
}

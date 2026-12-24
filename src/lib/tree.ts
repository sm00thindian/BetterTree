import type { GDate, Person, TreeData, TreeEvent } from './model'

// Graph helpers over TreeData. All functions are pure and cheap enough to call
// from render; heavier derived data is memoized in state/TreeContext.

export function parentsOf(t: TreeData, pid: number): Person[] {
  const p = t.people[pid]
  if (!p) return []
  const out: Person[] = []
  for (const fid of p.parentFamilyIds) {
    const f = t.families[fid]
    for (const id of [f?.fatherId, f?.motherId]) if (id && t.people[id]) out.push(t.people[id])
  }
  return out
}

export function fatherOf(t: TreeData, pid: number): Person | undefined {
  const f = t.families[t.people[pid]?.parentFamilyIds[0]]
  return f?.fatherId ? t.people[f.fatherId] : undefined
}

export function motherOf(t: TreeData, pid: number): Person | undefined {
  const f = t.families[t.people[pid]?.parentFamilyIds[0]]
  return f?.motherId ? t.people[f.motherId] : undefined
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

export function childrenOf(t: TreeData, pid: number): Person[] {
  const p = t.people[pid]
  if (!p) return []
  const seen = new Set<number>()
  const out: Person[] = []
  for (const fid of p.spouseFamilyIds)
    for (const cid of t.families[fid]?.childIds ?? [])
      if (!seen.has(cid) && t.people[cid]) {
        seen.add(cid)
        out.push(t.people[cid])
      }
  return out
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

export const birthOf = (t: TreeData, p: Person): TreeEvent | undefined =>
  p.birthEventId !== undefined ? t.events[p.birthEventId] : undefined
export const deathOf = (t: TreeData, p: Person): TreeEvent | undefined =>
  p.deathEventId !== undefined ? t.events[p.deathEventId] : undefined

/** Birth date, falling back to baptism/christening when no birth is recorded. */
export function birthDate(t: TreeData, p: Person): GDate | undefined {
  const b = birthOf(t, p)?.date
  if (b?.year !== undefined) return b
  for (const id of p.eventIds) {
    const e = t.events[id]
    if ((e.type === 'Baptism' || e.type === 'Christen') && e.date.year !== undefined) return e.date
  }
  return undefined
}

export function deathDate(t: TreeData, p: Person): GDate | undefined {
  const d = deathOf(t, p)?.date
  if (d?.year !== undefined) return d
  const bur = p.burialEventId !== undefined ? t.events[p.burialEventId]?.date : undefined
  return bur?.year !== undefined ? bur : undefined
}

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

/** Ancestors with generation numbers (1 = parents). Uses BFS, so pedigree collapse shows the shortest path. */
export function ancestorsOf(t: TreeData, pid: number, maxGen = 50): Map<number, number> {
  const out = new Map<number, number>()
  let frontier = [pid]
  for (let gen = 1; gen <= maxGen && frontier.length; gen++) {
    const next: number[] = []
    for (const id of frontier)
      for (const par of parentsOf(t, id))
        if (!out.has(par.id) && par.id !== pid) {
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
      for (const c of childrenOf(t, id))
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

function greats(n: number) {
  return n <= 0 ? '' : n === 1 ? 'great-' : `${ordinal(n)} great-`
}

/**
 * Describe how `targetId` is related to `fromId` ("Jane is your 2nd cousin once removed").
 * Blood relationships via the nearest common ancestor; falls back to spouse / in-law checks.
 */
export function relationship(t: TreeData, fromId: number, targetId: number): string | undefined {
  if (fromId === targetId) return 'Self'
  const blood = bloodRelationship(t, fromId, targetId)
  if (blood) return blood
  for (const s of spousesOf(t, fromId)) if (s.spouse?.id === targetId) return 'Spouse'
  // Spouse of a blood relative ("Spouse of great-grandfather")
  for (const s of spousesOf(t, targetId)) {
    const rel = s.spouse && bloodRelationship(t, fromId, s.spouse.id)
    if (rel) return `Spouse of ${rel.toLowerCase()}`
  }
  // Blood relative of a spouse ("Spouse’s mother")
  for (const s of spousesOf(t, fromId)) {
    const rel = s.spouse && bloodRelationship(t, s.spouse.id, targetId)
    if (rel) return `Spouse’s ${rel.toLowerCase()}`
  }
  return undefined
}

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
    if (!best || ga + gb < best.ga + best.gb) best = { ga, gb }
  }
  if (best) {
    const { ga, gb } = best
    if (gb === 0) {
      // target is an ancestor of `from`
      if (ga === 1) return gendered(target, 'Father', 'Mother', 'Parent')
      return `${greats(ga - 2)}${gendered(target, 'grandfather', 'grandmother', 'grandparent')}`.replace(/^./, (c) => c.toUpperCase())
    }
    if (ga === 0) {
      if (gb === 1) return gendered(target, 'Son', 'Daughter', 'Child')
      return `${greats(gb - 2)}${gendered(target, 'grandson', 'granddaughter', 'grandchild')}`.replace(/^./, (c) => c.toUpperCase())
    }
    if (ga === 1 && gb === 1) return gendered(target, 'Brother', 'Sister', 'Sibling')
    if (ga === 1) {
      const base = gendered(target, 'nephew', 'niece', 'nibling')
      return `${gb === 2 ? '' : greats(gb - 3) + 'grand-'}${base}`.replace(/^./, (c) => c.toUpperCase())
    }
    if (gb === 1) {
      const base = gendered(target, 'uncle', 'aunt', 'parent’s sibling')
      return `${ga === 2 ? '' : greats(ga - 3) + 'grand-'}${base}`.replace(/^./, (c) => c.toUpperCase())
    }
    const degree = Math.min(ga, gb) - 1
    const removed = Math.abs(ga - gb)
    return `${ordinal(degree)} cousin${removed ? ` ${times(removed)} removed` : ''}`.replace(/^./, (c) => c.toUpperCase())
  }
  return undefined
}

/** Simple ranked search across names, alt names and years. */
export function searchPeople(t: TreeData, query: string, limit = 20): Person[] {
  const q = query
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
  if (!q) return []
  const terms = q.split(/\s+/)
  const scored: { p: Person; score: number }[] = []
  for (const p of Object.values(t.people)) {
    const hay = `${p.fullName} ${p.altNames.join(' ')} ${p.nickname} ${birthYear(t, p) ?? ''}`
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
    if (!terms.every((term) => hay.includes(term))) continue
    let score = 0
    if (p.fullName.toLowerCase().startsWith(q)) score += 3
    if (p.surname.toLowerCase() === terms[terms.length - 1]) score += 2
    score -= p.fullName.length / 100
    scored.push({ p, score })
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, limit).map((s) => s.p)
}

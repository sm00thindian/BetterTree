import type { GDate, Person, Place, TreeData, TreeEvent } from './model'
import { regionsOf, sameTown } from './places'
import { earliest, latest } from './rmdate'
import {
  ancestorsOf,
  birthChildrenOf,
  birthDate,
  birthFact,
  birthOf,
  birthYear,
  childrenOf,
  datedAfterDeath,
  deathDate,
  deathFact,
  deathOf,
  isLikelyLiving,
  parentLinks,
  spousesOf,
} from './tree'

// Data-quality review: rules that flag likely errors and research gaps.

export type Severity = 'critical' | 'warning' | 'info'

export interface Issue {
  /** Stable id so "reviewed" state survives re-imports of the same tree */
  id: string
  rule: RuleId
  severity: Severity
  personId: number
  message: string
  /** Other people the finding is about (a child, a possible duplicate). The message may name them. */
  relatedIds?: number[]
  /** The facts whose dates were compared to make it, any of which may be the wrong one */
  dates?: number[]
}

export type RuleId =
  | 'death-before-birth'
  | 'too-old'
  | 'parent-too-young'
  | 'parent-too-old'
  | 'born-after-mother-death'
  | 'born-long-after-father-death'
  | 'married-too-young'
  | 'event-after-death'
  | 'possible-duplicate'
  | 'no-birth'
  | 'no-sources'
  | 'no-parents'
  | 'isolated'
  | 'unknown-sex'
  | 'living-flag'
  | 'text-date'
  | 'place-variant'

export const RULES: Record<RuleId, { label: string; severity: Severity; hint: string }> = {
  'death-before-birth': { label: 'Death before birth', severity: 'critical', hint: 'Dates are probably swapped or mistyped.' },
  'too-old': { label: 'Implausible age', severity: 'critical', hint: 'Lived more than 110 years, which is rare enough to double-check.' },
  'parent-too-young': { label: 'Parent very young', severity: 'critical', hint: 'Parent under 13 at a child’s birth, which may mean a wrong link or date.' },
  'parent-too-old': { label: 'Parent very old', severity: 'warning', hint: 'Mother over 50 or father over 70 at a child’s birth.' },
  'born-after-mother-death': { label: 'Born after mother died', severity: 'critical', hint: 'A child is born after the mother’s death date.' },
  'born-long-after-father-death': { label: 'Born long after father died', severity: 'critical', hint: 'A child is born more than 10 months after the father’s death.' },
  'married-too-young': { label: 'Married very young', severity: 'warning', hint: 'Marriage before age 14.' },
  'event-after-death': { label: 'Event after death', severity: 'warning', hint: 'A life event (not a burial, probate or LDS ordinance) is dated after death.' },
  'possible-duplicate': { label: 'Possible duplicate', severity: 'warning', hint: 'Same name as another person, with nothing in the tree to tell them apart.' },
  'no-birth': { label: 'No birth date', severity: 'info', hint: 'No birth or baptism date recorded.' },
  'no-sources': { label: 'Unsourced', severity: 'info', hint: 'No citations attached to the person or their events.' },
  'no-parents': { label: 'End of line', severity: 'info', hint: 'No parents recorded, a research opportunity.' },
  isolated: { label: 'Disconnected', severity: 'warning', hint: 'Not linked to any parent, spouse or child.' },
  'unknown-sex': { label: 'Unknown sex', severity: 'info', hint: 'Sex is not set.' },
  'living-flag': { label: 'Living flag mismatch', severity: 'info', hint: 'Marked living but has a death record, or very old without a death record.' },
  'text-date': { label: 'Unparsed date', severity: 'info', hint: 'Date is free text, so sorting and calculations may be off.' },
  'place-variant': { label: 'Place spelling variants', severity: 'info', hint: 'The same locality is spelled several ways.' },
}

/**
 * Open (not yet reviewed) findings, split the way the UI talks about them:
 * critical and warning findings are things "to fix"; info findings are "suggestions".
 */
export function openCounts(issues: Issue[], reviewed: ReadonlySet<string>) {
  const out = { critical: 0, warning: 0, info: 0, toFix: 0, suggestions: 0, total: 0 }
  for (const i of issues) {
    if (reviewed.has(i.id)) continue
    out[i.severity]++
    out.total++
  }
  out.toFix = out.critical + out.warning
  out.suggestions = out.info
  return out
}

/** "29 to fix · 101 suggestions", the one wording used for finding counts. */
export function openSummary(c: { toFix: number; suggestions: number }) {
  if (!c.toFix && !c.suggestions) return 'Nothing open'
  return `${c.toFix.toLocaleString()} to fix · ${c.suggestions.toLocaleString()} suggestion${c.suggestions === 1 ? '' : 's'}`
}

const SUFFIX_WORDS: Record<string, string> = { senior: 'sr', junior: 'jr', '1st': 'i', '2nd': 'ii', '3rd': 'iii', '4th': 'iv', '5th': 'v' }
/** A name suffix in one spelling, so "Jr." and "Junior" are the same and "Sr" and "Jr" are not */
function normSuffix(p: Person) {
  const s = p.suffix.toLowerCase().replace(/[^a-z0-9]/g, '')
  return SUFFIX_WORDS[s] ?? s
}

/** Whether two dates are more than two calendar years apart, whatever an imprecise one ("bef 1900") could mean */
function yearsApart(x?: GDate, y?: GDate) {
  const after = (p?: GDate, q?: GDate) => {
    const [from, to] = [earliest(p), latest(q)]
    // `latest` is where the period ends, so the year it falls in is the one before a whole number
    return from !== undefined && to !== undefined && Math.floor(from) - (Math.ceil(to) - 1) > 2
  }
  return after(x, y) || after(y, x)
}

/**
 * Whether the tree itself shows two people of one name to be different people: suffixes that differ
 * (Sr and Jr), births or deaths more than two years apart, or one descended from the other within
 * three generations, as a father and the son named after him are.
 */
function toldApart(t: TreeData, a: Person, c: Person) {
  const [sa, sc] = [normSuffix(a), normSuffix(c)]
  if (sa && sc && sa !== sc) return true
  if (yearsApart(birthDate(t, a), birthDate(t, c)) || yearsApart(deathDate(t, a), deathDate(t, c))) return true
  return ancestorsOf(t, a.id, 3).has(c.id) || ancestorsOf(t, c.id, 3).has(a.id)
}

function normName(p: Person) {
  return `${p.given} ${p.surname}`
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Whether anything cited says something of the person: themselves, a fact of theirs, or a fact shared with them */
export function personHasSources(t: TreeData, p: Person) {
  if (p.citationIds.length) return true
  return [...p.eventIds, ...(p.sharedEventIds ?? [])].some((id) => t.events[id]?.citationIds.length)
}

export function analyzeQuality(t: TreeData, now = new Date().getFullYear()): Issue[] {
  const issues: Issue[] = []
  const add = (rule: RuleId, p: Person, message: string, { suffix = '', related, dates }: { suffix?: string; related?: Person; dates?: number[] } = {}) =>
    issues.push({ id: `${rule}:${p.id}${suffix}`, rule, severity: RULES[rule].severity, personId: p.id, message, ...(related ? { relatedIds: [related.id] } : {}), ...(dates ? { dates } : {}) })

  for (const p of Object.values(t.people)) {
    const [born, died] = [birthFact(t, p), deathFact(t, p)]
    const [b, d] = [born?.date, died?.date]
    const [bE, bL, dE, dL] = [earliest(b), latest(b), earliest(d), latest(d)]
    if (bE !== undefined && dL !== undefined && dL < bE) add('death-before-birth', p, `Born ${b!.display}, died ${d!.display}`, { dates: [born!.id, died!.id] })
    if (bL !== undefined && dE !== undefined && dE - bL > 110) add('too-old', p, `Age at death ≈ ${Math.floor(dE - bL)}`, { dates: [born!.id, died!.id] })
    if (!d && p.deathEventId === undefined && b?.year !== undefined && now - b.year > 110 && p.living)
      add('living-flag', p, `Marked living but born ${b.year}`)
    if (p.living && (p.deathEventId !== undefined || d)) add('living-flag', p, 'Marked living but has a death record')

    // An adopted child or a stepchild says nothing about how old this parent was, or whether they were alive
    for (const c of birthChildrenOf(t, p.id)) {
      const childBorn = birthFact(t, c)
      const cb = childBorn?.date
      const [cE, cL] = [earliest(cb), latest(cb)]
      if (cE === undefined || cL === undefined) continue
      const about = (parentFact: TreeEvent) => ({ suffix: `:${c.id}`, related: c, dates: [parentFact.id, childBorn!.id] })
      if (bE !== undefined && bL !== undefined) {
        const maxAge = cL - bE
        const minAge = cE - bL
        if (maxAge < 13) add('parent-too-young', p, `≈${Math.max(0, Math.floor(maxAge))} at birth of ${c.fullName}`, about(born!))
        else if ((p.sex === 'F' && minAge > 50) || (p.sex !== 'F' && minAge > 70))
          add('parent-too-old', p, `≈${Math.floor(minAge)} at birth of ${c.fullName}`, about(born!))
      }
      if (dL !== undefined) {
        if (p.sex === 'F' && cE > dL)
          add('born-after-mother-death', p, `${c.fullName} born ${cb!.display}, mother died ${d!.display}`, about(died!))
        if (p.sex === 'M' && cE - dL > 0.85)
          add('born-long-after-father-death', p, `${c.fullName} born ${cb!.display}, father died ${d!.display}`, about(died!))
      }
    }

    for (const { familyId } of spousesOf(t, p.id)) {
      for (const eid of t.families[familyId]?.eventIds ?? []) {
        const e = t.events[eid]
        const mL = latest(e.date)
        if (e.type === 'Marriage' && mL !== undefined && bE !== undefined && mL - bE < 14)
          add('married-too-young', p, `Married ${e.date.display} at ≈${Math.max(0, Math.floor(mL - bE))}`, { suffix: `:${eid}`, dates: [born!.id, eid] })
      }
    }

    if (dL !== undefined) {
      for (const eid of p.eventIds) {
        const e = t.events[eid]
        // A will is written in life, but is often entered under the date it was proved
        if (datedAfterDeath(e.type) || /\bwill\b/i.test(e.type)) continue
        const eE = earliest(e.date)
        if (eE !== undefined && eE > dL + 0.1)
          add('event-after-death', p, `${e.type} ${e.date.display} after death ${d!.display}`, { suffix: `:${eid}`, dates: [died!.id, eid] })
      }
    }

    if (!b) add('no-birth', p, 'No birth or baptism date')
    if (!personHasSources(t, p)) add('no-sources', p, 'No citations')
    const hasParents = parentLinks(t, p.id).length > 0
    if (!hasParents && !isLikelyLiving(t, p, now)) add('no-parents', p, 'No parents recorded')
    if (!hasParents && !spousesOf(t, p.id).some((s) => s.spouse) && childrenOf(t, p.id).length === 0)
      add('isolated', p, 'No family links')
    if (p.sex === 'U') add('unknown-sex', p, 'Sex not recorded')
    // RootsMagic writes a date left blank as ".", which has nothing to show and is not a finding
    for (const ev of [birthOf(t, p), deathOf(t, p)])
      if (ev && ev.date.modifier === 'text' && ev.date.display) add('text-date', p, `${ev.type}: “${ev.date.display}”`, { suffix: `:${ev.id}` })
  }

  // Possible duplicates: same normalized name, and nothing in the tree that tells the two apart
  const byName = new Map<string, Person[]>()
  for (const p of Object.values(t.people)) {
    const k = normName(p)
    if (k.split(' ').length < 2) continue
    byName.set(k, [...(byName.get(k) ?? []), p])
  }
  for (const group of byName.values()) {
    if (group.length < 2) continue
    for (let i = 0; i < group.length; i++)
      for (let j = i + 1; j < group.length; j++) {
        const [a, c] = [group[i], group[j]]
        if (toldApart(t, a, c)) continue
        const yc = birthYear(t, c)
        add('possible-duplicate', a, `Matches #${c.id} ${c.fullName}${yc ? ` (b. ${yc})` : ''}`, { suffix: `:${c.id}`, related: c })
      }
  }
  return issues
}

export interface CauseGroup {
  /** The one fact whose date every finding in the group rests on; absent for a finding on its own */
  cause?: number
  items: Issue[]
}

/**
 * Findings with those that rest on one date brought together, since a single wrong date can raise several: the
 * date behind the most findings takes them first, and each finding is in one group only. A group stands where
 * its first finding stood, so the order given is kept.
 */
export function groupByCause(list: readonly Issue[]): CauseGroup[] {
  const byDate = new Map<number, Issue[]>()
  for (const i of list) for (const d of i.dates ?? []) byDate.set(d, [...(byDate.get(d) ?? []), i])
  const groupOf = new Map<Issue, CauseGroup>()
  // Dates by how many findings they are behind. One that has lost some to a bigger group waits for its new turn.
  const bySize: number[][] = []
  for (const [d, items] of byDate) (bySize[items.length] ??= []).push(d)
  for (let size = bySize.length - 1; size > 1; size--)
    for (const cause of bySize[size] ?? []) {
      const group = { cause, items: byDate.get(cause)!.filter((i) => !groupOf.has(i)) }
      if (group.items.length === size) for (const i of group.items) groupOf.set(i, group)
      else (bySize[group.items.length] ??= []).push(cause)
    }
  return [...new Set(list.map((i) => groupOf.get(i) ?? { items: [i] }))]
}

export interface PlaceVariantGroup {
  key: string
  names: { placeId: number; name: string; uses: number }[]
}

export function placeVariants(t: TreeData): PlaceVariantGroup[] {
  const uses = new Map<number, number>()
  for (const e of Object.values(t.events)) if (e.placeId) uses.set(e.placeId, (uses.get(e.placeId) ?? 0) + 1)
  const byKey = new Map<string, Place[]>()
  for (const pl of Object.values(t.places)) if (pl.key) byKey.set(pl.key, [...(byKey.get(pl.key) ?? []), pl])
  const groups: PlaceVariantGroup[] = []
  for (const [key, places] of byKey) {
    if (places.length < 2) continue
    // A key is only the first part and the country, so Norfolk, Virginia and Norfolk, Nebraska share one.
    // Each name joins the names it can be the same town as, which may bring two sets of them together.
    let towns: { place: Place; regions: string[] }[][] = []
    for (const place of places) {
      const regions = regionsOf(place.name)
      if (!regions.length) continue
      const same = towns.filter((town) => town.some((o) => sameTown(o.regions, regions)))
      towns = [...towns.filter((town) => !same.includes(town)), [...same.flat(), { place, regions }]]
    }
    // A name that says no region ("Norfolk, USA") is a spelling of the one town there is, and of neither when there are two
    const sets = towns.length > 1 ? towns.map((town) => town.map((o) => o.place)) : [places]
    sets.forEach((set, i) => groups.push({ key: `${key}#${i}`, names: set.map((pl) => ({ placeId: pl.id, name: pl.name, uses: uses.get(pl.id) ?? 0 })) }))
  }
  return groups
    .filter((g) => new Set(g.names.map((n) => n.name.toLowerCase())).size > 1)
    .map((g) => ({ ...g, names: g.names.sort((a, b) => b.uses - a.uses) }))
    .sort((a, b) => b.names.length - a.names.length)
}

/** 0–100 completeness score for one person. */
export function completeness(t: TreeData, p: Person): number {
  const checks: boolean[] = []
  const b = birthOf(t, p)
  checks.push(!!birthDate(t, p))
  checks.push(!!b?.placeId)
  if (!isLikelyLiving(t, p)) {
    checks.push(!!deathDate(t, p))
    checks.push(!!deathOf(t, p)?.placeId)
  }
  checks.push(parentLinks(t, p.id).length > 0)
  checks.push(personHasSources(t, p))
  checks.push(p.sex !== 'U')
  return Math.round((checks.filter(Boolean).length / checks.length) * 100)
}

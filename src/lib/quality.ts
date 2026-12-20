import type { Person, TreeData } from './model'
import { earliest, latest } from './rmdate'
import {
  ageAtDeath,
  birthDate,
  birthOf,
  birthYear,
  childrenOf,
  deathDate,
  deathOf,
  isLikelyLiving,
  parentsOf,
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
  'event-after-death': { label: 'Event after death', severity: 'warning', hint: 'A life event (not burial or probate) is dated after death.' },
  'possible-duplicate': { label: 'Possible duplicate', severity: 'warning', hint: 'Same name and similar birth year as another person.' },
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

const LIFE_AFTER_DEATH_OK = new Set(['Burial', 'Probate', 'Cremation', 'Obituary', 'Will', 'Memorial'])

function normName(p: Person) {
  return `${p.given} ${p.surname}`
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

export function personHasSources(t: TreeData, p: Person) {
  if (p.citationIds.length) return true
  return p.eventIds.some((id) => t.events[id]?.citationIds.length)
}

export function analyzeQuality(t: TreeData, now = new Date().getFullYear()): Issue[] {
  const issues: Issue[] = []
  const add = (rule: RuleId, p: Person, message: string, suffix = '', related?: Person) =>
    issues.push({ id: `${rule}:${p.id}${suffix}`, rule, severity: RULES[rule].severity, personId: p.id, message, ...(related ? { relatedIds: [related.id] } : {}) })

  for (const p of Object.values(t.people)) {
    const b = birthDate(t, p)
    const d = deathDate(t, p)
    const [bE, bL, dE, dL] = [earliest(b), latest(b), earliest(d), latest(d)]
    if (bE !== undefined && dL !== undefined && dL < bE) add('death-before-birth', p, `Born ${b!.display}, died ${d!.display}`)
    if (bL !== undefined && dE !== undefined && dE - bL > 110) add('too-old', p, `Age at death ≈ ${Math.floor(dE - bL)}`)
    if (!d && p.deathEventId === undefined && b?.year !== undefined && now - b.year > 110 && p.living)
      add('living-flag', p, `Marked living but born ${b.year}`)
    if (p.living && (p.deathEventId !== undefined || d)) add('living-flag', p, 'Marked living but has a death record')

    for (const c of childrenOf(t, p.id)) {
      const cb = birthDate(t, c)
      const [cE, cL] = [earliest(cb), latest(cb)]
      if (cE === undefined || cL === undefined) continue
      if (bE !== undefined && bL !== undefined) {
        const maxAge = cL - bE
        const minAge = cE - bL
        if (maxAge < 13) add('parent-too-young', p, `≈${Math.max(0, Math.floor(maxAge))} at birth of ${c.fullName}`, `:${c.id}`, c)
        else if ((p.sex === 'F' && minAge > 50) || (p.sex !== 'F' && minAge > 70))
          add('parent-too-old', p, `≈${Math.floor(minAge)} at birth of ${c.fullName}`, `:${c.id}`, c)
      }
      if (dL !== undefined) {
        if (p.sex === 'F' && cE > dL)
          add('born-after-mother-death', p, `${c.fullName} born ${cb!.display}, mother died ${d!.display}`, `:${c.id}`, c)
        if (p.sex === 'M' && cE - dL > 0.85)
          add('born-long-after-father-death', p, `${c.fullName} born ${cb!.display}, father died ${d!.display}`, `:${c.id}`, c)
      }
    }

    for (const { familyId } of spousesOf(t, p.id)) {
      for (const eid of t.families[familyId]?.eventIds ?? []) {
        const e = t.events[eid]
        const mL = latest(e.date)
        if (e.type === 'Marriage' && mL !== undefined && bE !== undefined && mL - bE < 14)
          add('married-too-young', p, `Married ${e.date.display} at ≈${Math.max(0, Math.floor(mL - bE))}`, `:${eid}`)
      }
    }

    if (dL !== undefined) {
      for (const eid of p.eventIds) {
        const e = t.events[eid]
        if (LIFE_AFTER_DEATH_OK.has(e.type) || e.type === 'Death') continue
        const eE = earliest(e.date)
        if (eE !== undefined && eE > dL + 0.1)
          add('event-after-death', p, `${e.type} ${e.date.display} after death ${d!.display}`, `:${eid}`)
      }
    }

    if (!b) add('no-birth', p, 'No birth or baptism date')
    if (!personHasSources(t, p)) add('no-sources', p, 'No citations')
    const hasParents = parentsOf(t, p.id).length > 0
    if (!hasParents && !isLikelyLiving(t, p, now)) add('no-parents', p, 'No parents recorded')
    if (!hasParents && !spousesOf(t, p.id).some((s) => s.spouse) && childrenOf(t, p.id).length === 0)
      add('isolated', p, 'No family links')
    if (p.sex === 'U') add('unknown-sex', p, 'Sex not recorded')
    for (const ev of [birthOf(t, p), deathOf(t, p)])
      if (ev && ev.date.modifier === 'text' && ev.date.raw) add('text-date', p, `${ev.type}: “${ev.date.display}”`, `:${ev.id}`)
  }

  // Possible duplicates: same normalized name, birth years within 2 (or both unknown with same parents absent)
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
        const ya = birthYear(t, a)
        const yc = birthYear(t, c)
        if (ya !== undefined && yc !== undefined && Math.abs(ya - yc) > 2) continue
        if (ya === undefined && yc === undefined && (ageAtDeath(t, a) ?? -1) !== (ageAtDeath(t, c) ?? -1)) continue
        add('possible-duplicate', a, `Matches #${c.id} ${c.fullName}${yc ? ` (b. ${yc})` : ''}`, `:${c.id}`, c)
      }
  }
  return issues
}

export interface PlaceVariantGroup {
  key: string
  names: { placeId: number; name: string; uses: number }[]
}

export function placeVariants(t: TreeData): PlaceVariantGroup[] {
  const uses = new Map<number, number>()
  for (const e of Object.values(t.events)) if (e.placeId) uses.set(e.placeId, (uses.get(e.placeId) ?? 0) + 1)
  const groups = new Map<string, PlaceVariantGroup>()
  for (const pl of Object.values(t.places)) {
    if (!pl.key) continue
    const g = groups.get(pl.key) ?? { key: pl.key, names: [] }
    g.names.push({ placeId: pl.id, name: pl.name, uses: uses.get(pl.id) ?? 0 })
    groups.set(pl.key, g)
  }
  return [...groups.values()]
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
  checks.push(parentsOf(t, p.id).length > 0)
  checks.push(personHasSources(t, p))
  checks.push(p.sex !== 'U')
  return Math.round((checks.filter(Boolean).length / checks.length) * 100)
}

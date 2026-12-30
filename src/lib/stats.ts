import type { Person, TreeData, TreeEvent } from './model'
import { occupationTitle, parseDetailPairs } from './text'
import { lineShares } from './heritage'
import { eventsOf } from './census'
import {
  ageAtDeath,
  ancestorsOf,
  birthDate,
  birthOf,
  birthChildrenOf,
  birthYear,
  datedAfterDeath,
  deathOf,
  lineParents,
  spousesOf,
} from './tree'

// Math.min(...xs) passes every value as an argument, which overflows the call
// stack at around 125,000 values. These give the same answers for any length.
export const minOf = (xs: number[]) => xs.reduce((a, b) => (b < a ? b : a), Infinity)
export const maxOf = (xs: number[]) => xs.reduce((a, b) => (b > a ? b : a), -Infinity)

export function mean(xs: number[]) {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN
}

export function median(xs: number[]) {
  if (!xs.length) return NaN
  const s = [...xs].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

/** Pearson correlation coefficient; NaN when fewer than 3 pairs or zero variance. */
export function pearson(xs: number[], ys: number[]) {
  const n = Math.min(xs.length, ys.length)
  if (n < 3) return NaN
  const mx = mean(xs.slice(0, n))
  const my = mean(ys.slice(0, n))
  let sxy = 0
  let sxx = 0
  let syy = 0
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx
    const dy = ys[i] - my
    sxy += dx * dy
    sxx += dx * dx
    syy += dy * dy
  }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : NaN
}

function linearRegression(xs: number[], ys: number[]) {
  const mx = mean(xs)
  const my = mean(ys)
  let num = 0
  let den = 0
  for (let i = 0; i < xs.length; i++) {
    num += (xs[i] - mx) * (ys[i] - my)
    den += (xs[i] - mx) ** 2
  }
  const slope = den ? num / den : 0
  return { slope, intercept: my - slope * mx }
}

/** The two ends of the trend, kept to the values the points have: carried further, it would show people with fewer than no children */
export function trendLine(points: { x: number; y: number }[]) {
  if (points.length < 3) return []
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  const { slope, intercept } = linearRegression(xs, ys)
  const low = minOf(ys)
  const high = maxOf(ys)
  return [minOf(xs), maxOf(xs)].map((x) => {
    const at = intercept + slope * x
    const y = Math.min(high, Math.max(low, at))
    return { x: y === at ? x : (y - intercept) / slope, y }
  })
}

export function countBy<T>(items: T[], key: (t: T) => string | undefined): { name: string; value: number }[] {
  const m = new Map<string, number>()
  for (const it of items) {
    const k = key(it)
    if (k) m.set(k, (m.get(k) ?? 0) + 1)
  }
  return [...m.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value)
}

export const decade = (y: number) => Math.floor(y / 10) * 10
export const century = (y: number) => Math.floor(y / 100) * 100

/** Per-person numeric features used by the correlation explorer. */
export interface PersonFeatures {
  id: number
  birthYear?: number
  lifespan?: number
  children?: number
  ageAtFirstChild?: number
  ageAtMarriage?: number
  spouseAgeGap?: number
  /** km between birth and death place (needs geocoding) */
  mobilityKm?: number
}

export function haversineKm(a: [number, number], b: [number, number]) {
  const R = 6371
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(b[0] - a[0])
  const dLng = toRad(b[1] - a[1])
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

export type Coords = Record<number, [number, number] | undefined>

export function personFeatures(t: TreeData, p: Person, coords: Coords = {}): PersonFeatures {
  const by = birthDate(t, p)
  // Children born to the person: an adopted child or a stepchild says nothing of family size or age at a first birth
  const kids = birthChildrenOf(t, p.id)
  const kidYears = kids.map((c) => birthDate(t, c)?.sort).filter((y): y is number => y !== undefined)
  const f: PersonFeatures = { id: p.id, birthYear: by?.year, lifespan: ageAtDeath(t, p) }
  // Only count children for people whose reproductive years are likely complete and recorded
  if (by?.year !== undefined && by.year < new Date().getFullYear() - 50) f.children = kids.length
  if (by?.sort !== undefined && kidYears.length) {
    const a = Math.min(...kidYears) - by.sort
    if (a >= 12 && a < 70) f.ageAtFirstChild = Math.floor(a)
  }
  for (const { spouse, familyId } of spousesOf(t, p.id)) {
    const fam = t.families[familyId]
    const marriage = fam.eventIds.map((id) => t.events[id]).find((e) => e.type === 'Marriage' && e.date.sort !== undefined)
    if (marriage && by?.sort !== undefined && f.ageAtMarriage === undefined) {
      const a = marriage.date.sort! - by.sort
      if (a >= 10 && a < 90) f.ageAtMarriage = Math.floor(a)
    }
    const sy = spouse ? birthDate(t, spouse)?.sort : undefined
    if (sy !== undefined && by?.sort !== undefined && f.spouseAgeGap === undefined) f.spouseAgeGap = Math.round(Math.abs(sy - by.sort))
  }
  const bp = birthOf(t, p)?.placeId
  const dp = deathOf(t, p)?.placeId
  const bc = bp ? coords[bp] : undefined
  const dc = dp ? coords[dp] : undefined
  if (bc && dc) f.mobilityKm = Math.round(haversineKm(bc, dc))
  return f
}

/** Facts mined from event detail strings (census & military imports). */
export function detailFacts(t: TreeData) {
  // By the value without regard to capitals, so "farmer" and "Farmer" are one. The first spelling met is shown.
  type Tally = Map<string, { name: string; people: Set<number> }>
  const religion: Tally = new Map()
  const occupation: Tally = new Map()
  const military: { personId: number; text: string; year?: number }[] = []
  const add = (m: Tally, k: string, pid: number) => {
    const name = k.replace(/\s+/g, ' ').trim()
    if (!name || /^(none|unknown|n\/?a|-)$/i.test(name)) return
    const entry = m.get(name.toLowerCase()) ?? { name, people: new Set<number>() }
    entry.people.add(pid)
    m.set(name.toLowerCase(), entry)
  }
  for (const e of Object.values(t.events)) {
    if (e.ownerType !== 'person') continue
    const pairs = parseDetailPairs(e.details)
    if (pairs.Religion) add(religion, pairs.Religion, e.ownerId)
    // A fact may hold a paragraph of notes; the job is counted, not the paragraph
    if (pairs.Occupation) add(occupation, occupationTitle(pairs.Occupation), e.ownerId)
    if (e.type === 'Occupation' && e.details && !pairs.Occupation) add(occupation, occupationTitle(e.details), e.ownerId)
    if (e.type === 'Religion' && e.details) add(religion, e.details, e.ownerId)
    if (e.type === 'Military') military.push({ personId: e.ownerId, text: e.details || e.note, year: e.date.year })
  }
  const toList = (m: Tally) => [...m.values()].map(({ name, people }) => ({ name, value: people.size, people: [...people] })).sort((a, b) => b.value - a.value)
  return { religion: toList(religion), occupation: toList(occupation), military }
}

/** Country most associated with a person: birth place, else the earliest event with a known country. */
export function personCountry(t: TreeData, p: Person, countryOf: (placeId: number) => string | undefined): string | undefined {
  const bp = p.birthEventId !== undefined ? t.events[p.birthEventId]?.placeId : undefined
  const fromBirth = bp ? countryOf(bp) : undefined
  if (fromBirth) return fromBirth
  const evs = p.eventIds
    .map((id) => t.events[id])
    .filter((e) => e.placeId && countryOf(e.placeId))
    .sort((a, b) => (a.date.sort ?? 9999) - (b.date.sort ?? 9999))
  return evs[0]?.placeId ? countryOf(evs[0].placeId) : undefined
}

/** A person's country for a chart: their own, or the one a child's birth puts them in */
export interface PlacedCountry {
  country: string
  /** Set when the country is not from a fact of the person's own: the child whose birth it is taken from */
  fromChild?: { child: Person; placeId: number; year?: number }
}

/**
 * The country a chart draws a person in. Their own comes first (`personCountry`), then the earliest placed
 * fact of a couple they were part of or census or residence shared with them: a marriage in Lucca is a fact
 * about both of them. A person none of those gives a country takes that of the earliest birth of a child of
 * theirs by birth: that birth shows where the mother was, and very likely the father. It is where they were
 * and not where they were from, so it is marked (`fromChild`) for the chart to draw apart, and nothing is
 * counted from it. One step only: never from a grandchild, nor from a child whose own country is taken this way.
 */
export function placedCountry(t: TreeData, p: Person, countryOf: (placeId: number) => string | undefined): PlacedCountry | undefined {
  const own = personCountry(t, p, countryOf)
  if (own) return { country: own }
  const earliest = (facts: TreeEvent[]) =>
    facts
      .flatMap((fact) => {
        const country = fact.placeId ? countryOf(fact.placeId) : undefined
        return country ? [{ fact, country }] : []
      })
      .sort((a, b) => (a.fact.date.sort ?? Infinity) - (b.fact.date.sort ?? Infinity))[0]
  // Their own facts gave nothing, so of these only a couple's facts and a shared household's can. A sealing
  // or another fact dated after death says nothing of where they were.
  const theirs = earliest(eventsOf(t, p).filter((e) => !datedAfterDeath(e.type)))
  if (theirs) return { country: theirs.country }
  const children = birthChildrenOf(t, p.id)
  const birth = earliest(children.flatMap((child) => birthOf(t, child) ?? []))
  const child = birth && children.find((c) => c.birthEventId === birth.fact.id)
  return child && { country: birth.country, fromChild: { child, placeId: birth.fact.placeId!, year: birth.fact.date.year } }
}

/**
 * "Paper-trail heritage": for each ancestral line of `rootId`, the country of the
 * most distant documented ancestor, weighted by 1/2^generation. When that
 * ancestor has no located events, the nearest descendant's country on the same
 * line is used instead.
 */
export function heritageBreakdown(
  t: TreeData,
  rootId: number,
  countryOf: (placeId: number) => string | undefined = (id) => t.places[id]?.country,
) {
  const country = (p: Person) => {
    const c = personCountry(t, p, countryOf)
    return c ? { names: [c] } : undefined
  }
  return lineShares(t, rootId, country, { inheritRoot: true, unknown: 'Undocumented' }).map(({ name, value }) => ({ name, value }))
}

/** Share of children who share a given name with a parent or grandparent. */
export function namingPatterns(t: TreeData) {
  let checked = 0
  let afterParent = 0
  let afterGrandparent = 0
  const firstNames = new Map<string, number>()
  const lineOf = (x: Person) => Object.values(lineParents(t, x.id)).filter((y): y is Person => !!y)
  for (const p of Object.values(t.people)) {
    const given = p.given.split(/\s+/).filter(Boolean)
    if (given[0]) firstNames.set(given[0], (firstNames.get(given[0]) ?? 0) + 1)
    if (!p.parentFamilyIds.length || !given.length) continue
    checked++
    const parents = lineOf(p)
    const pNames = new Set(parents.flatMap((x) => x.given.split(/\s+/)))
    const gpNames = new Set(parents.flatMap((x) => lineOf(x).flatMap((g) => g.given.split(/\s+/))))
    if (given.some((g) => pNames.has(g))) afterParent++
    else if (given.some((g) => gpNames.has(g))) afterGrandparent++
  }
  return {
    checked,
    afterParent,
    afterGrandparent,
    topFirstNames: [...firstNames.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value),
  }
}

export function generationDepth(t: TreeData, rootId: number) {
  let max = 0
  for (const g of ancestorsOf(t, rootId).values()) max = Math.max(max, g)
  return max
}

export function birthYears(t: TreeData) {
  return Object.values(t.people)
    .map((p) => birthYear(t, p))
    .filter((y): y is number => y !== undefined)
}

/**
 * For each ancestral generation of `rootId` (1 = parents), how many ancestor
 * slots are filled, and the countries those ancestors are associated with.
 */
export function originsByGeneration(
  t: TreeData,
  rootId: number,
  countryOf: (placeId: number) => string | undefined,
  maxGen = 8,
) {
  const rows: { gen: number; slots: number; found: number; countries: Record<string, number>; unknown: number }[] = []
  let frontier: (number | undefined)[] = [rootId]
  for (let gen = 1; gen <= maxGen; gen++) {
    const next: (number | undefined)[] = []
    for (const id of frontier) {
      const line = id ? lineParents(t, id) : undefined
      next.push(line?.father?.id, line?.mother?.id)
    }
    const countries: Record<string, number> = {}
    let found = 0
    let unknown = 0
    for (const id of next) {
      if (!id) continue
      found++
      const c = personCountry(t, t.people[id], countryOf)
      if (c) countries[c] = (countries[c] ?? 0) + 1
      else unknown++
    }
    if (!found) break
    rows.push({ gen, slots: next.length, found, countries, unknown })
    frontier = next
  }
  return rows
}

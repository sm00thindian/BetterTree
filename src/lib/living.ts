import type { Person, TreeData, TreeEvent } from './model'
import { birthFact, datedAfterDeath } from './tree'
import { THIS_YEAR } from './now'

/** The facts that show a person has died, whether or not the death itself is written. Whole names only: "Death of father" is a fact of the living. */
const DEATH_SIGNS = /^(death|burial|reburial|interment|cremation|funeral|obituary|probate|inquest)$/i
const GENERATION = 28
const LONGEST_LIFE = 110

/** The later end of a range: someone born "between 1910 and 1930" may be the younger age */
const latestYear = (e: TreeEvent | undefined) => e?.date.year2 ?? e?.date.year
const mayLive = (born: number) => THIS_YEAR - born < LONGEST_LIFE

/**
 * Marks the living in a tree whose file has no mark for them, as GEDCOM has none: anyone with no sign of death
 * who could still be alive is taken to be. Someone with no birth date either is judged by the dates of their other
 * facts, and by the closest relatives whose birth is dated, a generation at a time, so that a cousin entered by
 * name only is still hidden with the living. The latest year wins throughout, since hiding someone long dead costs
 * less than showing someone alive.
 */
export function markLiving(t: Pick<TreeData, 'people' | 'families' | 'events'>) {
  const { people, families, events } = t
  const everyone = Object.values(people)

  const born = new Map<number, number>()
  /** Roughly when someone was born, going by the last thing they are known to have done: a wedding, a move */
  const guessed = new Map<number, number>()
  for (const p of everyone) {
    const year = latestYear(birthFact(t, p))
    if (year !== undefined) {
      born.set(p.id, year)
      continue
    }
    let last = -Infinity
    for (const id of [...p.eventIds, ...p.spouseFamilyIds.flatMap((f) => families[f].eventIds)])
      if (!datedAfterDeath(events[id].type)) last = Math.max(last, latestYear(events[id]) ?? -Infinity)
    if (last > -Infinity) guessed.set(p.id, last - GENERATION)
  }
  const about = (id: number) => born.get(id) ?? guessed.get(id) ?? -Infinity

  /** Parents, siblings, partners and children, each with how many generations above the person they are */
  const relatives = (p: Person): [number, number][] => {
    const members = (familyId: number, up: number) => {
      const f = families[familyId]
      return [[f.fatherId, up], [f.motherId, up], ...f.childIds.map((c) => [c, up - 1])].filter((x): x is [number, number] => x[0] !== undefined)
    }
    return [...p.parentFamilyIds.flatMap((f) => members(f, 1)), ...p.spouseFamilyIds.flatMap((f) => members(f, 0))]
  }

  // Relatives among whom no birth is dated would each be searched to the last cousin, so they are judged in one walk
  const undated = new Map<number, number>()
  const level = new Map<number, number>()
  for (const start of everyone) {
    if (level.has(start.id)) continue
    const group = [start.id]
    level.set(start.id, 0)
    let latest = -Infinity
    for (const id of group) {
      const at = level.get(id)!
      latest = Math.max(latest, about(id) + at * GENERATION)
      for (const [relative, up] of relatives(people[id])) {
        if (level.has(relative)) continue
        level.set(relative, at + up)
        group.push(relative)
      }
    }
    if (!group.some((id) => born.has(id))) for (const id of group) undated.set(id, latest - level.get(id)! * GENERATION)
  }

  /** The year someone was born at the latest, by the nearest dated birth and every estimate met on the way to it */
  const search = (id: number): number => {
    const seen = new Set([id])
    let ring: [number, number][] = [[id, 0]]
    let latest = -Infinity
    while (ring.length) {
      for (const [q, up] of ring) latest = Math.max(latest, about(q) + up * GENERATION)
      if (mayLive(latest) || ring.some(([q]) => born.has(q))) break
      const next: [number, number][] = []
      for (const [q, up] of ring)
        for (const [relative, step] of relatives(people[q])) {
          if (seen.has(relative)) continue
          seen.add(relative)
          next.push([relative, up + step])
        }
      ring = next
    }
    return latest
  }
  for (const p of everyone) {
    if (p.eventIds.some((id) => DEATH_SIGNS.test(events[id].type))) continue
    if (mayLive(undated.get(p.id) ?? search(p.id))) p.living = true
  }
}

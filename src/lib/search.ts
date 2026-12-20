import type { Person, TreeData } from './model'
import { searchPeople } from './tree'

export interface SearchResults {
  people: Person[]
  surnames: { name: string; count: number }[]
  places: { id: number; name: string; uses: number }[]
  sources: { id: number; name: string; citations: number }[]
  pages: { to: string; label: string }[]
}

/** Lower-case and strip accents, so "Rhone" finds "Rhône". */
export const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()

/**
 * Everything in a tree that matches a query: people, surnames, places, sources
 * and the app's own pages. Every word must match; names that start with the
 * query rank first, then the most used.
 */
export function searchTree(t: TreeData, query: string, pages: { to: string; label: string }[] = []): SearchResults {
  const q = fold(query)
  if (!q) return { people: [], surnames: [], places: [], sources: [], pages: [] }
  const terms = q.split(/\s+/)
  const matches = (text: string) => {
    const hay = fold(text)
    return terms.every((term) => hay.includes(term))
  }
  const rank = <T extends { name: string }>(items: T[], weight: (x: T) => number, limit: number) =>
    items
      .filter((x) => matches(x.name))
      .sort((a, b) => Number(fold(b.name).startsWith(q)) - Number(fold(a.name).startsWith(q)) || weight(b) - weight(a) || a.name.localeCompare(b.name))
      .slice(0, limit)

  const surnameCounts = new Map<string, number>()
  for (const p of Object.values(t.people)) if (p.surname) surnameCounts.set(p.surname, (surnameCounts.get(p.surname) ?? 0) + 1)
  const placeUses = new Map<number, number>()
  for (const e of Object.values(t.events)) if (e.placeId) placeUses.set(e.placeId, (placeUses.get(e.placeId) ?? 0) + 1)

  return {
    people: searchPeople(t, query, 8),
    surnames: rank([...surnameCounts].map(([name, count]) => ({ name, count })), (s) => s.count, 4),
    places: rank(Object.values(t.places).filter((pl) => pl.name.trim()).map((pl) => ({ id: pl.id, name: pl.name, uses: placeUses.get(pl.id) ?? 0 })), (pl) => pl.uses, 5),
    sources: rank(Object.values(t.sources).map((s) => ({ id: s.id, name: s.name, citations: s.citationIds.length })), (s) => s.citations, 4),
    pages: pages.filter((p) => matches(p.label)).slice(0, 4),
  }
}

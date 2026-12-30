import { describe, expect, it } from 'vitest'
import { TreeBuilder, yearDate } from './fixtures'
import { searchTree } from '../search'
import type { Place, Source } from '../model'

function sample() {
  const b = new TreeBuilder()
  b.person(1, 'Adam', 'Stone', 'M', yearDate(1850)).person(2, 'Beth', 'Reed', 'F', yearDate(1852)).person(3, 'Carl', 'Stone', 'M', yearDate(1875))
  const place = (id: number, name: string) => (b.t.places[id] = { id, name, parts: name.split(', ') } as Place)
  place(1, 'Lyon, Rhône, France')
  place(2, 'Stonehaven, Kincardineshire, Scotland')
  place(3, 'Stone, Staffordshire, England')
  // Stonehaven is used twice, Stone once
  b.t.events[1].placeId = 2
  b.t.events[2].placeId = 2
  b.t.events[3].placeId = 3
  b.t.sources[1] = { id: 1, name: 'Parish register, Stonehaven', citationIds: [1, 2] } as Source
  b.t.sources[2] = { id: 2, name: '1881 Census of Scotland', citationIds: [3] } as Source
  return b.t
}
const PAGES = [
  { to: '/sources', label: 'Sources' },
  { to: '/map', label: 'Map' },
]

describe('searchTree', () => {
  const t = sample()
  it('returns nothing for an empty query', () => {
    expect(searchTree(t, '  ', PAGES)).toEqual({ people: [], surnames: [], places: [], sources: [], pages: [] })
  })
  it('finds people, surnames, places and sources for one word', () => {
    const r = searchTree(t, 'stone', PAGES)
    expect(r.people.map((p) => p.id).sort()).toEqual([1, 3])
    expect(r.surnames).toEqual([{ name: 'Stone', count: 2 }])
    expect(r.sources.map((s) => s.id)).toEqual([1])
  })
  it('ranks names that start with the query first, then the most used', () => {
    expect(searchTree(t, 'stone').places.map((p) => p.id)).toEqual([2, 3])
    expect(searchTree(t, 'scotland').places.map((p) => p.id)).toEqual([2])
  })
  it('ignores accents and case, and needs every word to match', () => {
    expect(searchTree(t, 'rhone').places.map((p) => p.id)).toEqual([1])
    expect(searchTree(t, 'LYON france').places.map((p) => p.id)).toEqual([1])
    expect(searchTree(t, 'lyon scotland').places).toEqual([])
  })
  it('finds pages by name', () => {
    expect(searchTree(t, 'sour', PAGES).pages).toEqual([{ to: '/sources', label: 'Sources' }])
  })
})

it('leaves out anyone skipped before the list of people is cut short', () => {
  const b = new TreeBuilder()
  for (let id = 1; id <= 9; id++) b.person(id, 'Ida', 'Stone', 'F')
  const all = searchTree(b.t, 'ida').people.map((p) => p.id)
  expect(all).toHaveLength(8)
  const kept = searchTree(b.t, 'ida', [], (p) => p.id === all[0]).people.map((p) => p.id)
  expect(kept).toHaveLength(8)
  expect(kept).not.toContain(all[0])
})

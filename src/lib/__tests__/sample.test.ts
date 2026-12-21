import { describe, expect, it } from 'vitest'
import { buildSampleTree } from '../../data/sampleTree'
import { groupShares } from '../heritage'
import { analyzeQuality, placeVariants } from '../quality'
import { SAMPLE_TREE_ID } from '../storage'

describe('the sample family', () => {
  const t = buildSampleTree()
  const people = Object.values(t.people)
  const born = (id: number) => t.events[t.people[id].birthEventId!].date.year!

  it('is the same every time it is built', () => {
    expect(buildSampleTree()).toEqual(t)
    expect(t.id).toBe(SAMPLE_TREE_ID)
    expect(people.length).toBeGreaterThan(100)
  })

  it('holds together: every family, event, place and citation points at something that exists', () => {
    for (const f of Object.values(t.families)) {
      for (const id of [f.fatherId, f.motherId, ...f.childIds]) expect(t.people[id!]).toBeDefined()
      for (const id of f.childIds) expect(t.people[id].parentFamilyIds).toContain(f.id)
    }
    for (const e of Object.values(t.events)) {
      expect(e.ownerType === 'person' ? t.people[e.ownerId] : t.families[e.ownerId]).toBeDefined()
      if (e.placeId) expect(t.places[e.placeId]).toBeDefined()
      for (const c of e.citationIds) expect(t.sources[t.citations[c].sourceId]).toBeDefined()
    }
    for (const p of people) for (const id of [...p.eventIds, ...p.spouseFamilyIds.map(() => p.birthEventId!)]) expect(t.events[id]).toBeDefined()
    // Every place is already on the map, so nothing has to be looked up
    for (const pl of Object.values(t.places)) expect(pl.geo).toMatchObject({ lat: expect.any(Number), lng: expect.any(Number) })
  })

  it('is a plausible family: parents are adults, and the ancestors reach six generations back', () => {
    for (const f of Object.values(t.families))
      for (const child of f.childIds) {
        expect(born(child) - born(f.motherId!)).toBeGreaterThanOrEqual(19)
        expect(born(child) - born(f.motherId!)).toBeLessThanOrEqual(42)
        expect(born(child) - born(f.fatherId!)).toBeGreaterThanOrEqual(19)
      }
    expect(t.people[1].living).toBe(true)
    expect(t.people[32]).toBeDefined()
    // The Irish line stops a generation early
    expect(t.people[40]).toBeUndefined()
    expect(new Set(Object.values(t.places).map((pl) => pl.country))).toEqual(new Set(['Norway', 'United States', 'Ireland', 'Canada', 'United Kingdom']))
  })

  it('has the planted mistakes for the Review page, and no others of the serious kind', () => {
    const rules = analyzeQuality(t, 2026).map((i) => i.rule)
    expect(rules.filter((r) => r === 'death-before-birth')).toHaveLength(1)
    expect(rules).toContain('possible-duplicate')
    expect(rules).toContain('no-sources')
    expect(placeVariants(t).length).toBeGreaterThan(0)
    const serious = analyzeQuality(t, 2026).filter((i) => i.severity === 'critical')
    expect(new Set(serious.map((i) => i.personId)).size).toBe(1)
  })

  it('shows both kinds of heritage: a recorded group, and one a record names', () => {
    expect(groupShares(t, 1).find((s) => !s.unknown)).toMatchObject({ name: 'French Canadian', value: 25 })
    expect(groupShares(t, 1, { withRecords: true }).find((s) => s.fromRecords)).toMatchObject({ name: 'Scottish', value: 12.5 })
  })
})

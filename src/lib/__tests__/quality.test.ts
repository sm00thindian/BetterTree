import { describe, expect, it } from 'vitest'
import { TreeBuilder, yearDate } from './fixtures'
import { analyzeQuality, openCounts, openSummary, placeVariants, type Issue } from '../quality'
import { placeKey } from '../places'

const rules = (t: ReturnType<typeof analyzeQuality>) => t.map((i) => i.rule)

describe('analyzeQuality', () => {
  it('flags impossible and implausible dates', () => {
    const b = new TreeBuilder()
    b.person(1, 'Ann', 'Moss', 'F', yearDate(1900, 5, 1), yearDate(1899))
    b.person(2, 'Ben', 'Moss', 'M', yearDate(1800), yearDate(1920))
    const r = analyzeQuality(b.t, 2025)
    expect(r.find((i) => i.personId === 1)?.rule).toBe('death-before-birth')
    expect(r.some((i) => i.personId === 2 && i.rule === 'too-old')).toBe(true)
  })
  it('does not flag year-only dates that could be consistent', () => {
    const b = new TreeBuilder()
    b.person(1, 'Cal', 'Moss', 'M', yearDate(1901), yearDate(1901, 3, 2))
    expect(rules(analyzeQuality(b.t, 2025))).not.toContain('death-before-birth')
  })
  it('checks parent ages and posthumous births', () => {
    const b = new TreeBuilder()
    b.person(1, 'Dan', 'Moss', 'M', yearDate(1890), yearDate(1915, 1, 1))
    b.person(2, 'Eve', 'Moss', 'F', yearDate(1905), yearDate(1950))
    b.person(3, 'Fay', 'Moss', 'F', yearDate(1916, 12, 1))
    b.family(1, 2, [3])
    const r = rules(analyzeQuality(b.t, 2025))
    expect(r).toContain('parent-too-young') // mother ~11
    expect(r).toContain('born-long-after-father-death')
  })
  it('finds likely duplicates', () => {
    const b = new TreeBuilder()
    b.person(1, 'Gil', 'Moss', 'M', yearDate(1850)).person(2, 'Gil', 'Moss', 'M', yearDate(1851))
    b.person(3, 'Gil', 'Moss', 'M', yearDate(1890))
    const dups = analyzeQuality(b.t, 2025).filter((i) => i.rule === 'possible-duplicate')
    expect(dups.map((d) => d.id)).toEqual(['possible-duplicate:1:2'])
    // The other person is recorded so the UI can link to them and respect "hide living"
    expect(dups[0].relatedIds).toEqual([2])
  })
  it('groups place spelling variants', () => {
    const b = new TreeBuilder()
    for (const [id, name] of [[1, 'Ste Anne, Quebec, Canada'], [2, 'Sainte-Anne, Québec, Canada'], [3, 'Other, Ohio, USA']] as const)
      b.t.places[id] = { id, name, parts: name.split(', '), key: placeKey(name) }
    expect(placeVariants(b.t)).toHaveLength(1)
  })
})

describe('openCounts', () => {
  const issue = (id: string, severity: Issue['severity']): Issue => ({ id, rule: 'no-birth', severity, personId: 1, message: '' })
  const issues = [issue('a', 'critical'), issue('b', 'warning'), issue('c', 'warning'), issue('d', 'info'), issue('e', 'info')]
  it('separates findings to fix from suggestions and skips reviewed ones', () => {
    const c = openCounts(issues, new Set(['b', 'e']))
    expect(c).toMatchObject({ critical: 1, warning: 1, info: 1, toFix: 2, suggestions: 1, total: 3 })
    expect(openSummary(c)).toBe('2 to fix · 1 suggestion')
  })
  it('says so when nothing is open', () => {
    expect(openSummary(openCounts(issues, new Set(['a', 'b', 'c', 'd', 'e'])))).toBe('Nothing open')
  })
})

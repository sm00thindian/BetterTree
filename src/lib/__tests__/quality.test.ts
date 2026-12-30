import { describe, expect, it } from 'vitest'
import { TreeBuilder, yearDate } from './fixtures'
import { analyzeQuality, openCounts, openSummary, placeVariants, type Issue, groupByCause } from '../quality'
import { placeKey } from '../places'
import { parseRMDate } from '../rmdate'

const rules = (t: ReturnType<typeof analyzeQuality>) => t.map((i) => i.rule)
/** The spelling-variant groups of a tree that holds just these places */
const variantsOf = (names: string[]) => {
  const b = new TreeBuilder()
  names.forEach((name, i) => (b.t.places[i + 1] = { id: i + 1, name, parts: name.split(', '), key: placeKey(name) }))
  return placeVariants(b.t)
}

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
  it('does not judge a step-parent or adoptive parent by the child’s birth', () => {
    const b = new TreeBuilder()
    // Hal is five years older than his stepson; Ida adopted Jem and died long before the tree says he was born
    b.person(1, 'Hal', 'Moss', 'M', yearDate(1890), yearDate(1960))
    b.person(2, 'Ida', 'Moss', 'F', yearDate(1850), yearDate(1894))
    b.person(3, 'Jem', 'Moss', 'M', yearDate(1895))
    b.t.families[b.family(1, 2, [3])].ties = { 3: { father: 'step', mother: 'adopted' } }
    const r = rules(analyzeQuality(b.t, 2025))
    expect(r).not.toContain('parent-too-young')
    expect(r).not.toContain('born-after-mother-death')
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
  it('does not call people duplicates when the tree tells them apart', () => {
    const b = new TreeBuilder()
    // A father and the son named after him, neither with a birth date
    b.person(1, 'Asa', 'Thorne', 'M').person(2, 'Asa', 'Thorne', 'M').person(3, 'Nell', 'Thorne', 'F')
    b.family(1, 3, [2])
    // Namesakes told apart by suffix alone, however it is written
    b.person(4, 'Ira', 'Vane', 'M').person(5, 'Ira', 'Vane', 'M').person(6, 'Ira', 'Vane', 'M')
    b.t.people[4].suffix = 'Sr.'
    b.t.people[5].suffix = 'Junior'
    b.t.people[6].suffix = 'Jr'
    // No birth dates, and deaths a generation apart
    b.person(7, 'Otis', 'Pell', 'M', undefined, yearDate(1850)).person(8, 'Otis', 'Pell', 'M', undefined, yearDate(1890))
    // "Died before 1900" does not rule out 1885, so these two may still be one man
    b.person(9, 'Saul', 'Rudd', 'M', undefined, { ...yearDate(1900), modifier: 'before' }).person(10, 'Saul', 'Rudd', 'M', undefined, yearDate(1885))
    const dups = analyzeQuality(b.t, 2025).filter((i) => i.rule === 'possible-duplicate')
    // What remains: the two records that are both "Ira Vane Jr", and the pair the dates cannot separate
    expect(dups.map((d) => d.id)).toEqual(['possible-duplicate:5:6', 'possible-duplicate:9:10'])
  })
  it('does not flag facts that are dated after death as a matter of course', () => {
    const b = new TreeBuilder()
    b.person(1, 'Ada', 'Quill', 'F', yearDate(1820), yearDate(1880))
    for (const type of ['LDS Baptism', 'LDS Endowment', 'LDS Seal to parents', 'Baptism (LDS)', 'Burial', 'Probate', 'Funeral', 'Obituary', 'Will'])
      b.event(1, type, yearDate(1995))
    expect(rules(analyzeQuality(b.t, 2025))).not.toContain('event-after-death')
    b.event(1, 'Residence', yearDate(1895))
    expect(analyzeQuality(b.t, 2025).filter((i) => i.rule === 'event-after-death').map((i) => i.message)).toEqual(['Residence 1895 after death 1880'])
  })
  it('lists a date it could not read, and not one left blank', () => {
    const { t } = new TreeBuilder().person(1, 'A', 'Quill', 'M', parseRMDate('.'), parseRMDate('Twhen the mill burned'))
    expect(analyzeQuality(t).filter((i) => i.rule === 'text-date').map((i) => i.message)).toEqual(['Death: “when the mill burned”'])
  })
  it('groups place spelling variants', () => {
    expect(variantsOf(['Ste Anne, Quebec, Canada', 'Sainte-Anne, Québec, Canada', 'Other, Ohio, USA'])).toHaveLength(1)
  })
  it('keeps same-named towns apart in the spelling variants', () => {
    const names = [
      'Norfolk, USA', // could be either Norfolk, so it is a spelling of neither, wherever it comes in the list
      'Norfolk, Virginia, USA', 'Norfolk, Norfolk City, VA', 'Norfolk, Va.', // one town three ways
      'Norfolk, Madison, Nebraska, USA', // another town, written once
      'Salem, Essex, Massachusetts', 'Salem, Mass., USA', 'Salem, Marion, Oregon, United States', 'Salem, OR',
    ]
    const groups = variantsOf(names)
    expect(groups.map((g) => g.names.map((n) => n.name).sort()).sort()).toEqual([
      ['Norfolk, Norfolk City, VA', 'Norfolk, Va.', 'Norfolk, Virginia, USA'],
      ['Salem, Essex, Massachusetts', 'Salem, Mass., USA'],
      ['Salem, Marion, Oregon, United States', 'Salem, OR'],
    ])
    expect(new Set(groups.map((g) => g.key)).size).toBe(3)
    expect(variantsOf([...names].reverse())).toHaveLength(3)
  })
  it('still groups spellings that differ in the county, the abbreviation, an older name or how far they go', () => {
    const sizes = (names: string[]) => variantsOf(names).map((g) => g.names.length)
    expect(sizes(['Montréal, Île-de-Montréal, Québec, Canada', 'Montreal, Hochelaga, Quebec, Canada', 'Montreal, P.Q., Canada', 'Montreal, Canada'])).toEqual([4])
    expect(sizes(['Kingston, Frontenac, Ontario', 'Kingston, Frontenac, Upper Canada', 'Kingston, Ont.'])).toEqual([3])
    expect(sizes(['Halifax, N.S., Canada', 'Halifax, Nova Scotia, Canada'])).toEqual([2])
    expect(sizes(['Charleston, S.C., USA', 'Charleston, South Carolina, USA'])).toEqual([2])
    expect(sizes(['Boston, Lincs, England', 'Boston, Lincolnshire, England', 'Boston, England'])).toEqual([3])
    expect(sizes(['Sevilla, Andalucía, España', 'Sevilla, Andalucia, Spain'])).toEqual([2])
    // The middle name links the two that share nothing with each other, in whatever order they come
    const depths = ['Aprigliano, Cosenza, Italy', 'Aprigliano, Calabria, Italy', 'Aprigliano, Cosenza, Calabria, Italy']
    expect(sizes(depths)).toEqual([3])
    expect(sizes([...depths].reverse())).toEqual([3])
    // Virginia and West Virginia are two states
    expect(sizes(['Charleston, West Virginia, USA', 'Charleston, Virginia, USA'])).toEqual([])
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

describe('groupByCause', () => {
  const grouped = (b: TreeBuilder) => groupByCause(analyzeQuality(b.t, 2025).filter((i) => i.severity !== 'info')).map((g) => ({ cause: g.cause, rules: g.items.map((i) => `${i.rule}:${i.personId}`).sort() }))

  it('brings the findings one wrong death date raises together, with each finding once', () => {
    // Died 1787 for 1878: before her own birth (which is also an event after her death), before her child's, and before a home she had
    const b = new TreeBuilder().person(1, 'Lena', 'Moe', 'F', yearDate(1850), yearDate(1787)).person(2, 'Nils', 'Moe', 'M', yearDate(1875))
    b.family(undefined, 1, [2])
    b.event(1, 'Residence', yearDate(1870))
    expect(grouped(b)).toEqual([{ cause: b.t.people[1].deathEventId, rules: ['born-after-mother-death:1', 'death-before-birth:1', 'event-after-death:1', 'event-after-death:1'] }])
  })
  it('counts a birth as one date, whether a rule reads it as the birth or as one of the facts', () => {
    // Born 1900 for 1840: after his own death, and too young for both his children
    const b = new TreeBuilder().person(1, 'Lars', 'Moe', 'M', yearDate(1900), yearDate(1880)).person(2, 'Nils', 'Moe', 'M', yearDate(1870)).person(3, 'Olga', 'Moe', 'F', yearDate(1875))
    b.family(1, undefined, [2, 3])
    expect(grouped(b)).toEqual([{ cause: b.t.people[1].birthEventId, rules: ['death-before-birth:1', 'event-after-death:1', 'parent-too-young:1', 'parent-too-young:1'] }])
  })
  it('puts what both parents are flagged for down to the child', () => {
    const b = new TreeBuilder().person(1, 'Arne', 'Moe', 'M', yearDate(1800)).person(2, 'Berit', 'Lund', 'F', yearDate(1802)).person(3, 'Dag', 'Moe', 'M', yearDate(1899))
    b.family(1, 2, [3])
    expect(grouped(b)).toEqual([{ cause: b.t.people[3].birthEventId, rules: ['parent-too-old:1', 'parent-too-old:2'] }])
  })
  it('leaves findings that share no date on their own, in the order given', () => {
    const b = new TreeBuilder().person(1, 'Arne', 'Moe', 'M', yearDate(1800), yearDate(1850)).person(2, 'Berit', 'Lund', 'F', yearDate(1802), yearDate(1851))
    b.event(1, 'Residence', yearDate(1860))
    b.event(2, 'Residence', yearDate(1870))
    const list = analyzeQuality(b.t, 2025)
    const groups = groupByCause(list)
    expect(list.filter((i) => i.rule === 'event-after-death')).toHaveLength(2)
    expect(groups.every((g) => g.cause === undefined && g.items.length === 1)).toBe(true)
    expect(groups.map((g) => g.items[0])).toEqual(list)
  })
})

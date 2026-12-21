import { describe, expect, it } from 'vitest'
import { earliest, latest, parseRMDate } from '../rmdate'

describe('parseRMDate', () => {
  it('parses exact encoded dates', () => {
    const d = parseRMDate('D.+18940119..+00000000..')
    expect(d).toMatchObject({ year: 1894, month: 1, day: 19, modifier: 'exact', display: '19 Jan 1894' })
  })
  it('reads the about qualifier and before/after modifiers', () => {
    expect(parseRMDate('D.+18500000.A+00000000..')).toMatchObject({ year: 1850, modifier: 'about', display: 'abt. 1850' })
    expect(parseRMDate('DB+16070315..+00000000..')).toMatchObject({ year: 1607, month: 3, day: 15, modifier: 'before' })
    expect(parseRMDate('DA+16070000..+00000000..')).toMatchObject({ modifier: 'after' })
  })
  it('handles ranges', () => {
    const d = parseRMDate('D-+19170000..+19180000..')
    expect(d).toMatchObject({ year: 1917, year2: 1918, modifier: 'between', display: '1917–1918' })
    expect(d.sort).toBe(1917.5)
  })
  it('parses French and Spanish free-text dates', () => {
    expect(parseRMDate('T8 Août 1765')).toMatchObject({ year: 1765, month: 8, day: 8, lang: 'fr' })
    expect(parseRMDate('T23 Janv 1762')).toMatchObject({ year: 1762, month: 1, lang: 'fr' })
    expect(parseRMDate('T14 Agosto 1923')).toMatchObject({ year: 1923, month: 8, lang: 'es' })
    expect(parseRMDate('T1987-01-17')).toMatchObject({ year: 1987, month: 1, day: 17 })
    expect(parseRMDate('TPrior to 1834?')).toMatchObject({ year: 1834, modifier: 'before' })
  })
  it('does not take English autumn months for French', () => {
    for (const [text, month] of [['Sept 1850', 9], ['12 Oct 1850', 10], ['November 1850', 11], ['Dec 1850', 12]] as const) {
      const d = parseRMDate(`T${text}`)
      expect(d).toMatchObject({ year: 1850, month })
      expect(d.lang).toBeUndefined()
    }
    expect(parseRMDate('T3 Octobre 1701')).toMatchObject({ month: 10, lang: 'fr' })
    expect(parseRMDate('T3 Décembre 1701')).toMatchObject({ month: 12, lang: 'fr' })
  })
  it('treats empty and day-only dates as yearless', () => {
    expect(parseRMDate('.').year).toBeUndefined()
    expect(parseRMDate('').display).toBe('')
    expect(parseRMDate('D.+00001222..+00000000..').year).toBeUndefined()
  })
  it('gives conservative bounds for imprecise dates', () => {
    const y = parseRMDate('D.+19010000..+00000000..')
    const exact = parseRMDate('D.+19010302..+00000000..')
    expect(earliest(y)).toBe(1901)
    expect(latest(y)).toBe(1902)
    // "Born 1901, died 2 Mar 1901" must not be provably impossible
    expect(latest(exact)! < earliest(y)!).toBe(false)
  })
})

import { describe, expect, it } from 'vitest'
import { decodeSortDate, earliest, latest, parseRMDate, reparseDates } from '../rmdate'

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
  it('reads "from … to …", an open "from" and "since" as RootsMagic writes them', () => {
    const span = parseRMDate('DS+19000000..+19100000..')
    expect(span).toMatchObject({ year: 1900, year2: 1910, modifier: 'from', display: 'from 1900 to 1910' })
    expect(latest(span)).toBe(1911)
    const open = parseRMDate('DF+19150000..+00000000..')
    expect(open).toMatchObject({ year: 1915, modifier: 'from', display: 'from 1915' })
    expect(open.year2).toBeUndefined()
    expect(latest(open)).toBe(Infinity)
    expect(parseRMDate('DI+19120000..+00000000..')).toMatchObject({ year: 1912, modifier: 'after', display: 'after 1912' })
  })
  it('shows a double date as written and counts it by the later year', () => {
    const d = parseRMDate('D.+17500210/.+00000000..')
    expect(d).toMatchObject({ year: 1751, month: 2, day: 10, modifier: 'exact', display: '10 Feb 1750/51' })
    expect(Math.floor(d.sort!)).toBe(1751)
    expect(parseRMDate('D.+16990000/.+00000000..').display).toBe('1699/1700')
    expect(parseRMDate('D.+17090301/.+00000000..').display).toBe('1 Mar 1709/10')
    expect(parseRMDate('D-+17500000/.+17520000..')).toMatchObject({ year: 1751, year2: 1752, display: '1750/51–1752' })
  })
  it('keeps the word for how sure a date is, and treats a doubted date as approximate', () => {
    expect(parseRMDate('D.+18200000.5+00000000..')).toMatchObject({ year: 1820, modifier: 'about', display: 'probably 1820' })
    expect(parseRMDate('D.+18210103.4+00000000..')).toMatchObject({ day: 3, modifier: 'about', display: 'possibly 3 Jan 1821' })
    expect(parseRMDate('D.+18010000.?+00000000..').display).toBe('maybe 1801')
    expect(parseRMDate('D.+18050000.6+00000000..')).toMatchObject({ modifier: 'exact', display: 'certainly 1805' })
    expect(parseRMDate('DB+18500000.5+00000000..')).toMatchObject({ modifier: 'before', display: 'probably before 1850' })
    expect(parseRMDate('D.+18060000.S+00000000..')).toMatchObject({ modifier: 'about', display: 'abt. 1806' })
  })
  it('reads stored dates again from their RootsMagic text', () => {
    const stale = { ...parseRMDate('DS+19000000..+19100000..'), modifier: 'after' as const, display: 'after 1900', year2: undefined }
    const text = parseRMDate('TThursday 5 May 1808')
    const t = { events: { 1: { date: stale }, 2: { date: text } }, disproven: { 3: { date: { ...stale } } }, media: { 1: { date: { ...stale } }, 2: {} } }
    reparseDates(t as unknown as Parameters<typeof reparseDates>[0])
    expect(t.events[1].date).toMatchObject({ modifier: 'from', year2: 1910, display: 'from 1900 to 1910' })
    expect(t.disproven[3].date).toMatchObject({ modifier: 'from', year2: 1910 })
    expect(t.media[1].date).toMatchObject({ modifier: 'from', year2: 1910 })
    expect(t.events[2].date).toBe(text)
    // Once read with the current rules, a tree is not read again
    const read = t.events[1].date
    reparseDates(t as unknown as Parameters<typeof reparseDates>[0])
    expect(t.events[1].date).toBe(read)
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
  it('reads where RootsMagic sorts a fact, and when it has no sort date', () => {
    expect(decodeSortDate('6698754251260166156')).toMatchObject({ year: 1899, month: 6, day: 3 })
    expect(decodeSortDate('6698754251260166156')!.sort).toBe(parseRMDate('D.+18990603..+00000000..').sort)
    // "After 1850" is stored at the end of its year, which is the date's own year with no month or day
    expect(decodeSortDate('6671519348240154655')).toEqual({ year: 1850, month: undefined, day: undefined, sort: parseRMDate('DA+18500000..+00000000..').sort })
    // No sort date, a date of only a day and month, and a column the file does not have
    expect(decodeSortDate('9223372036854775807')).toBeUndefined()
    expect(decodeSortDate('9223243393994326028')).toBeUndefined()
    expect(decodeSortDate('')).toBeUndefined()
  })
})

import { describe, expect, it } from 'vitest'
import { decodeSortDate, earliest, latest, parseRMDate, reparseDates, sortedAs, sortsAsDated } from '../rmdate'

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
    expect(parseRMDate('DI+19120000..+00000000..')).toMatchObject({ year: 1912, modifier: 'after', display: 'since 1912' })
  })
  it('keeps the word the owner chose, whatever it is read as', () => {
    const shown = (raw: string) => [parseRMDate(raw).display, parseRMDate(raw).modifier]
    expect(shown('DY+18700000..+00000000..')).toEqual(['by 1870', 'before'])
    expect(shown('DU+18680000..+00000000..')).toEqual(['until 1868', 'before'])
    expect(shown('DT+18690000..+00000000..')).toEqual(['to 1869', 'before'])
    expect(shown('DB+18390000..+00000000..')).toEqual(['before 1839', 'before'])
    expect(shown('DO+18900000..+18910000..')).toEqual(['1890 or 1891', 'between'])
    expect(shown('DR+18800000..+18850000..')).toEqual(['1880–1885', 'between'])
  })
  it('reads a quarter date, which names no month', () => {
    const q2 = parseRMDate('R.+18450200..+00000000..')
    expect(q2).toMatchObject({ display: 'Q2 1845', year: 1845, modifier: 'exact' })
    expect(q2.month).toBeUndefined()
    expect(q2.quarter).toBe(2)
    // It comes among dated facts in the middle of April to June
    expect(q2.sort).toBeGreaterThan(parseRMDate('D.+18450401..+00000000..').sort!)
    expect(q2.sort).toBeLessThan(parseRMDate('D.+18450630..+00000000..').sort!)
    // The same kind of date with no quarter in it is a plain year, here a double one
    expect(parseRMDate('R.+17960000/.+00000000..')).toMatchObject({ display: '1796/97', year: 1797 })
  })
  it('reads a Quaker date by the calendar of its time', () => {
    // Fifth month, when the year began in March
    expect(parseRMDate('Q.+17080512..+00000000..')).toMatchObject({ display: '12da 5mo 1708', year: 1708, month: 7, day: 12 })
    // The eleventh and twelfth months closed the old-style year: January and February of the next
    expect(parseRMDate('Q.+17081100..+00000000..')).toMatchObject({ display: '11mo 1708', year: 1709, month: 1 })
    expect(parseRMDate('Q.+17080300..+00000000..').sort!).toBeLessThan(parseRMDate('Q.+17081200..+00000000..').sort!)
    expect(parseRMDate('Q.+17081000..+00000000..')).toMatchObject({ year: 1708, month: 12 })
    // From 1752 the first month is January
    expect(parseRMDate('Q.+17600512..+00000000..')).toMatchObject({ display: '12da 5mo 1760', month: 5 })
  })
  it('knows what RootsMagic sorts each of these by, so its own sort date is not taken for one set by hand', () => {
    // The sort dates are the ones RootsMagic 12 stored for these dates
    const same = (raw: string, stored: string) => {
      const { year, month, day } = decodeSortDate(stored)!
      expect({ year, month, day }).toEqual(sortedAs(parseRMDate(raw)))
      expect(sortsAsDated(decodeSortDate(stored)!, parseRMDate(raw))).toBe(true)
    }
    same('R.+18450200..+00000000..', '6668282952942616588')
    same('Q.+17080512..+00000000..', '6591270959509929996')
    same('D.+17500210/.+00000000..', '6615300786134974476')
    same('D.-00450000..+00000000..', '5604166803487981580')
    same('DI+19120000..+00000000..', '6706422262532144158')
  })
  it('shows "say" as written, and a text date with words it cannot read as it was written', () => {
    expect(parseRMDate('D.+18060000.S+00000000..')).toMatchObject({ display: 'say 1806', modifier: 'about' })
    expect(parseRMDate('TWhitsun week 1799')).toMatchObject({ display: 'Whitsun week 1799', year: 1799 })
    expect(parseRMDate('T1er janvier 1800')).toMatchObject({ display: '1er janvier 1800', year: 1800, month: 1 })
    // Linking words are not in the way
    expect(parseRMDate('Tle 8 Août 1765')).toMatchObject({ display: '8 Aug 1765' })
    expect(parseRMDate('T3 de mayo de 1820')).toMatchObject({ display: '3 May 1820' })
    expect(parseRMDate('TPrior to 1834?')).toMatchObject({ display: 'before 1834', modifier: 'before' })
  })
  it('writes a year before the common era as BC', () => {
    expect(parseRMDate('D.-00450000..+00000000..')).toMatchObject({ display: '45 BC', year: -45 })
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
    expect(parseRMDate('D.+18060000.S+00000000..')).toMatchObject({ modifier: 'about', display: 'say 1806' })
  })
  it('reads stored dates again from their RootsMagic text', () => {
    const stale = { ...parseRMDate('DS+19000000..+19100000..'), modifier: 'after' as const, display: 'after 1900', year2: undefined }
    const text = parseRMDate('TThursday 5 May 1808')
    const t = { events: { 1: { date: stale }, 2: { date: text } }, disproven: { 3: { date: { ...stale } } }, media: { 1: { date: { ...stale } }, 2: {} } }
    reparseDates(t as unknown as Parameters<typeof reparseDates>[0])
    expect(t.events[1].date).toMatchObject({ modifier: 'from', year2: 1910, display: 'from 1900 to 1910' })
    expect(t.disproven[3].date).toMatchObject({ modifier: 'from', year2: 1910 })
    expect(t.media[1].date).toMatchObject({ modifier: 'from', year2: 1910 })
    // A text date is read again as text: its day of the week is not a word that is read, so it is shown as written
    expect(t.events[2].date).toMatchObject({ display: 'Thursday 5 May 1808', year: 1808, month: 5, day: 5 })
    // Once read with the current rules, a tree is not read again
    const read = t.events[1].date
    reparseDates(t as unknown as Parameters<typeof reparseDates>[0])
    expect(t.events[1].date).toBe(read)
  })
  it('lets go of a stored sort date that is only RootsMagic\'s own for the date as it is read now', () => {
    // Kept when a quarter was read as a month, and one the owner did set
    const quarter = { date: { ...parseRMDate('R.+18450200..+00000000..'), month: 2 }, sortDate: decodeSortDate('6668282952942616588') }
    const set = { date: parseRMDate('.'), sortDate: decodeSortDate('6643021123538649100') }
    const blank = { date: parseRMDate('.') }
    const t = { events: { 1: quarter, 2: set, 3: blank }, media: {} }
    reparseDates(t as unknown as Parameters<typeof reparseDates>[0])
    expect(t.events[1].sortDate).toBeUndefined()
    expect(t.events[1].date).toMatchObject({ display: 'Q2 1845', quarter: 2 })
    expect(t.events[2].sortDate).toMatchObject({ year: 1800, month: 6, day: 1 })
    expect(t.events[3].date).toBe(blank.date)
  })
  it('reads the words that open a text date', () => {
    expect(parseRMDate('Tca. 1800')).toMatchObject({ modifier: 'about', display: 'abt. 1800' })
    expect(parseRMDate('Tapres 1800')).toMatchObject({ modifier: 'after', display: 'after 1800' })
    expect(parseRMDate('Tcalendar 1800')).toMatchObject({ modifier: 'exact', display: 'calendar 1800' })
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

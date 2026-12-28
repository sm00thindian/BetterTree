import type { DateModifier, GDate, TreeData } from './model'

// RootsMagic stores dates as encoded strings, e.g.
//   "D.+18940119..+00000000.."  exact date 19 Jan 1894
//   "D.+18500000.A+00000000.."  about 1850 (qualifier at index 12)
//   "DB+16070315..+00000000.."  before 15 Mar 1607 (modifier at index 1)
//   "D-+19170000..+19180000.."  between 1917 and 1918
//   "DS+19000000..+19100000.."  from 1900 to 1910
//   "D.+17500210/.+00000000.."  10 Feb 1750/51, a double date ("/" at index 11)
//   "T8 Août 1765"              free text (often French/Spanish records)
//   "." or ""                   no date
// The letters are the ones the RootsMagic community worked out (sqlitetoolsforrootsmagic.com, "Date Decoder").

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const MODIFIER_CODES: Record<string, DateModifier> = {
  A: 'after',
  I: 'after', // "since"
  B: 'before',
  Y: 'before', // "by"
  U: 'before', // "until"
  T: 'before', // "to"
  F: 'from', // "from", with no end
  S: 'from', // "from … to …"
  '-': 'between',
  R: 'between',
  O: 'between', // "or"
}

const QUALIFIER_CODES: Record<string, DateModifier> = {
  A: 'about',
  C: 'about',
  S: 'about',
  E: 'estimated',
  L: 'calculated',
}

// How sure the tree's owner is of a date. The word is shown as written; a doubted date is treated as approximate.
const CONFIDENCE_WORDS: Record<string, string> = {
  '?': 'maybe',
  1: 'perhaps',
  2: 'apparently',
  3: 'likely',
  4: 'possibly',
  5: 'probably',
  6: 'certainly',
}

// Month names in the languages that show up in North American / French records.
const MONTH_WORDS: { re: RegExp; month: number; lang: GDate['lang'] }[] = [
  { re: /^janv/, month: 1, lang: 'fr' },
  { re: /^févr|^fevr/, month: 2, lang: 'fr' },
  { re: /^mars$/, month: 3, lang: 'fr' },
  { re: /^avr/, month: 4, lang: 'fr' },
  { re: /^mai$/, month: 5, lang: 'fr' },
  { re: /^juin$/, month: 6, lang: 'fr' },
  { re: /^juil/, month: 7, lang: 'fr' },
  { re: /^août|^aout/, month: 8, lang: 'fr' },
  // "Sept", "Oct", "Nov" and "Dec" are English abbreviations too, so only the French spellings count as French
  { re: /^septembre/, month: 9, lang: 'fr' },
  { re: /^octobre/, month: 10, lang: 'fr' },
  { re: /^novembre/, month: 11, lang: 'fr' },
  { re: /^déc|^decembre/, month: 12, lang: 'fr' },
  { re: /^enero/, month: 1, lang: 'es' },
  { re: /^febrero/, month: 2, lang: 'es' },
  { re: /^marzo/, month: 3, lang: 'es' },
  { re: /^abril/, month: 4, lang: 'es' },
  { re: /^mayo/, month: 5, lang: 'es' },
  { re: /^junio/, month: 6, lang: 'es' },
  { re: /^julio/, month: 7, lang: 'es' },
  { re: /^agosto/, month: 8, lang: 'es' },
  { re: /^sep?tiembre/, month: 9, lang: 'es' },
  { re: /^octubre/, month: 10, lang: 'es' },
  { re: /^noviembre/, month: 11, lang: 'es' },
  { re: /^diciembre/, month: 12, lang: 'es' },
  { re: /^jan/, month: 1, lang: 'en' },
  { re: /^feb/, month: 2, lang: 'en' },
  { re: /^mar/, month: 3, lang: 'en' },
  { re: /^apr/, month: 4, lang: 'en' },
  { re: /^may/, month: 5, lang: 'en' },
  { re: /^jun/, month: 6, lang: 'en' },
  { re: /^jul/, month: 7, lang: 'en' },
  { re: /^aug/, month: 8, lang: 'en' },
  { re: /^sep/, month: 9, lang: 'en' },
  { re: /^oct/, month: 10, lang: 'en' },
  { re: /^nov/, month: 11, lang: 'en' },
  { re: /^dec/, month: 12, lang: 'en' },
]

function sortValue(year?: number, month?: number, day?: number) {
  if (year === undefined) return undefined
  return year + ((month ?? 6.5) - 1) / 12 + ((day ?? 15) - 1) / 365
}

/**
 * RootsMagic's sort date: where it puts a fact among the others, which the owner can set by hand. It is a 64-bit
 * number, so it is read as text. The first date's year plus 10000 starts at bit 49, its month at bit 45 and its
 * day at bit 39. A year field with every bit set is no year at all, which is how an empty sort date and a date
 * of only a day and month are stored. An "after" date has month 15 and day 63, to come last in its year; those
 * read as no month and no day, as the date itself has them. `sort` is a fractional year, the scale of `GDate.sort`.
 */
export function decodeSortDate(text: string): { year: number; month?: number; day?: number; sort: number } | undefined {
  if (!/^\d+$/.test(text)) return undefined
  const n = BigInt(text)
  const yearField = Number(n >> 49n)
  if (yearField === 0 || yearField >= 0x3fff) return undefined
  const year = yearField - 10000
  const part = (shift: bigint, mask: bigint, most: number) => {
    const value = Number((n >> shift) & mask)
    return value >= 1 && value <= most ? value : undefined
  }
  const month = part(45n, 0xfn, 12)
  const day = part(39n, 0x3fn, 31)
  return { year, month, day, sort: sortValue(year, month, day)! }
}

export function formatYMD(year?: number, month?: number, day?: number, yearLabel?: string) {
  const parts: string[] = []
  if (day) parts.push(String(day))
  if (month) parts.push(MONTHS_SHORT[month - 1])
  if (year !== undefined) parts.push(yearLabel ?? String(year))
  return parts.join(' ')
}

/** A double date as it is written: "1750/51", or "1699/1700" when the century turns */
function doubleYear(oldStyle: number) {
  const next = oldStyle + 1
  return `${oldStyle}/${next % 100 === 0 ? next : String(next % 100).padStart(2, '0')}`
}

const PREFIX: Partial<Record<DateModifier, string>> = {
  about: 'abt.',
  estimated: 'est.',
  calculated: 'calc.',
  before: 'before',
  after: 'after',
  from: 'from',
}

const ENCODED = /^[A-Z].[+-]\d{8}/

function parseEncoded(raw: string): GDate {
  // One half of the string: sign, year, month, day, then "/" for a double date
  const half = (at: number) => {
    const y = Number(raw.slice(at + 1, at + 5)) * (raw[at] === '-' ? -1 : 1)
    const month = Number(raw.slice(at + 5, at + 7)) || undefined
    const day = Number(raw.slice(at + 7, at + 9)) || undefined
    if (!y) return { month, day, text: formatYMD(undefined, month, day) }
    // A double date stores the old-style year. The year it is counted and sorted by is the next one, as RootsMagic does.
    const double = raw[at + 9] === '/'
    const year = double ? y + 1 : y
    return { year, month, day, text: formatYMD(year, month, day, double ? doubleYear(y) : undefined) }
  }
  const { text: a, ...first } = half(2)
  const second = raw.length >= 22 ? half(13) : { text: '', year: undefined }
  let modifier: DateModifier = MODIFIER_CODES[raw[1]] ?? 'exact'
  const qual = QUALIFIER_CODES[raw[12]]
  if (modifier === 'exact' && qual) modifier = qual
  const year2 = modifier === 'between' || modifier === 'from' ? second.year : undefined

  let display: string
  if (modifier === 'between') {
    display = year2 ? `${a}–${second.text}` : a
    if (qual) display = `abt. ${display}`
  } else if (modifier === 'from' && year2) {
    display = `from ${a} to ${second.text}`
  } else {
    display = PREFIX[modifier] ? `${PREFIX[modifier]} ${a}` : a
  }
  // A doubted date is shown by its own word ("probably 1820") and treated as approximate; "certainly" (6) stays exact
  const confidence = CONFIDENCE_WORDS[raw[12]]
  if (confidence) {
    display = `${confidence} ${display}`
    if (modifier === 'exact' && raw[12] !== '6') modifier = 'about'
  }
  const sortYear =
    modifier === 'between' && first.year !== undefined && year2 !== undefined
      ? (first.year + year2) / 2
      : first.year
  return {
    raw,
    display,
    ...first,
    year2,
    modifier,
    sort: modifier === 'between' ? sortYear : sortValue(first.year, first.month, first.day),
  }
}

/** Best-effort parse of a free-text date such as "14 Agosto 1923" or "Prior to 1834?". */
export function parseTextDate(text: string): GDate {
  const raw = text
  const t = text.trim()
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t)
  if (iso) {
    const [year, month, day] = [Number(iso[1]), Number(iso[2]), Number(iso[3])]
    return { raw, display: formatYMD(year, month, day), year, month, day, modifier: 'exact', sort: sortValue(year, month, day) }
  }
  const lower = t.toLowerCase()
  let modifier: DateModifier = 'text'
  if (/^(prior to|before|bef\.?|avant)\b/.test(lower)) modifier = 'before'
  else if (/^(after|aft\.?|après)\b/.test(lower)) modifier = 'after'
  else if (/^(about|abt\.?|circa|ca\.?|vers)\b/.test(lower) || lower.endsWith('?')) modifier = 'about'

  const tokens = lower.replace(/[,.?]/g, ' ').split(/\s+/).filter(Boolean)
  let year: number | undefined
  let month: number | undefined
  let day: number | undefined
  let lang: GDate['lang']
  for (const tok of tokens) {
    if (/^\d{3,4}$/.test(tok)) year = Number(tok)
    else if (/^\d{1,2}$/.test(tok)) day = Number(tok)
    else if (month === undefined) {
      const hit = MONTH_WORDS.find((m) => m.re.test(tok))
      if (hit) {
        month = hit.month
        lang = hit.lang
      }
    }
  }
  if (year === undefined) return { raw, display: t, modifier: 'text' }
  if (modifier === 'text') modifier = 'exact'
  if (modifier === 'before' || modifier === 'after' || modifier === 'about') day = day && month ? day : undefined
  const base = formatYMD(year, month, day)
  return {
    raw,
    display: PREFIX[modifier] ? `${PREFIX[modifier]} ${base}` : base,
    year,
    month,
    day,
    modifier,
    lang: lang === 'en' ? undefined : lang,
    sort: sortValue(year, month, day),
  }
}

export function parseRMDate(raw: string | null | undefined): GDate {
  const s = (raw ?? '').trim()
  if (!s || s === '.') return { raw: s, display: '', modifier: 'text' }
  if (s[0] === 'T') return parseTextDate(s.slice(1))
  if (ENCODED.test(s)) return parseEncoded(s)
  return parseTextDate(s)
}

/** Raise this when `parseEncoded` reads a date differently, so stored trees are read again. */
export const DATE_RULES = 2

/**
 * Reads every encoded date again from the RootsMagic text it was stored with, so a tree or pack saved before a
 * date rule changed gets it too. A tree already read with these rules is left alone, and so are free-text
 * dates: their stored text has lost the leading "T".
 */
export function reparseDates(t: Pick<TreeData, 'events' | 'disproven' | 'media' | 'dateRules'>) {
  if (t.dateRules === DATE_RULES) return
  const again = (d: GDate) => (ENCODED.test(d.raw) ? parseEncoded(d.raw) : d)
  for (const e of [...Object.values(t.events), ...Object.values(t.disproven ?? {})]) e.date = again(e.date)
  for (const m of Object.values(t.media)) if (m.date) m.date = again(m.date)
  t.dateRules = DATE_RULES
}

/** Whole years between two dates, or undefined when either lacks a year. */
export function yearsBetween(a?: GDate, b?: GDate): number | undefined {
  if (a?.sort === undefined || b?.sort === undefined) return undefined
  return Math.floor(b.sort - a.sort)
}

export function isPrecise(d?: GDate) {
  return !!d && d.year !== undefined && (d.modifier === 'exact' || d.modifier === 'about')
}

/** Earliest fractional year a (possibly imprecise) date could mean. */
export function earliest(d?: GDate): number | undefined {
  if (d?.year === undefined) return undefined
  if (d.modifier === 'before') return -Infinity
  if (d.modifier === 'about' || d.modifier === 'estimated') return d.year - 2
  return d.year + ((d.month ?? 1) - 1) / 12 + (d.month && d.day ? (d.day - 1) / 365 : 0)
}

/** Latest fractional year a (possibly imprecise) date could mean. */
export function latest(d?: GDate): number | undefined {
  if (d?.year === undefined) return undefined
  if (d.modifier === 'after') return Infinity
  if ((d.modifier === 'between' || d.modifier === 'from') && d.year2 !== undefined) return d.year2 + 1
  // "From 1915" with no end says when something began, not when it stopped
  if (d.modifier === 'from') return Infinity
  if (d.modifier === 'about' || d.modifier === 'estimated') return d.year + 3
  if (!d.month) return d.year + 1
  return d.year + (d.month - 1) / 12 + (d.day ? d.day / 365 : 1 / 12)
}

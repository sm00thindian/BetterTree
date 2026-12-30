import type { Citation, Family, GDate, Media, ParentTie, Person, Place, Source, TreeData, TreeEvent } from './model'
import { DATE_RULES, parseRMDate } from './rmdate'
import { makePlace, validCoords } from './places'
import { cleanText } from './text'
import { applyMediaRules } from './mediakind'
import { FAMILYSEARCH_ID, GEDCOM_RULES, mediaKind } from './importing'
import { markLiving } from './living'
import { VITAL_SLOT, blankPerson } from './tree'

// Reads a GEDCOM file, the text format nearly every genealogy program and site can export, into TreeData.
// Versions 5.5, 5.5.1 and 7 are close enough to be read by one parser. Programs differ in what they add
// (tags that begin with "_") and in how freely dates are written, so anything not understood is passed over
// or kept as text, never refused.

interface Line {
  tag: string
  xref?: string
  value: string
  kids: Line[]
}

/** The text of the file. GEDCOM is UTF-8 now; older files are UTF-16 or a Windows code page. */
export function decodeGedcom(bytes: Uint8Array): string {
  const utf16 = utf16Of(bytes)
  if (utf16) return new TextDecoder(utf16).decode(bytes)
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    // ANSEL puts an accent before its letter, which no browser reads: every accented name would come out wrong
    if (/^\s*1 CHAR ANSEL/m.test(new TextDecoder('latin1').decode(bytes.subarray(0, 4096))))
      throw new Error('This GEDCOM file uses an old character set (ANSEL). Export it again and choose UTF-8.')
    // A damaged letter or two, such as one a program cut in half at the end of a line, does not make the rest of a
    // UTF-8 file another code page. Windows text almost never reads as UTF-8 letters by chance.
    const loose = new TextDecoder('utf-8').decode(bytes)
    const damaged = loose.match(/\uFFFD/g)?.length ?? 0
    const letters = loose.match(/[^\0-\x7F\uFFFD]/g)?.length ?? 0
    if (hasUtf8Mark(bytes) || letters > damaged) return loose
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

const utf16Of = (bytes: Uint8Array) => (bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le' : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : undefined)
const hasUtf8Mark = (bytes: Uint8Array) => bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf

/** Whether a file opens as a GEDCOM does. Only its first bytes are looked at, which may end in the middle of a letter. */
export function isGedcom(bytes: Uint8Array): boolean {
  const start = bytes.subarray(hasUtf8Mark(bytes) ? 3 : 0, 64)
  return /^\s*0 HEAD\b/.test(new TextDecoder(utf16Of(start) ?? 'latin1').decode(start).replace(/^\uFEFF/, ''))
}

function parseLines(text: string): Line[] {
  const top: Line[] = []
  const open: Line[] = []
  let last: Line | undefined
  for (const raw of text.replace(/^\uFEFF/, '').split(/\r\n?|\n/)) {
    const m = /^\s*(\d{1,2}) (?:@([^@\s]+)@ )?([A-Z][A-Z0-9_]*|_[A-Za-z0-9_]+)(?: (.*))?$/.exec(raw)
    if (!m) {
      // Some programs leave a line break inside a note: it belongs to what came before. Tags are in capitals, so
      // "12 graves here" is such a line too.
      if (last && raw.trim()) last.value += `\n${raw}`
      continue
    }
    const level = Number(m[1])
    const value = (m[4] ?? '').replace(/@@/g, '@')
    const parent = open[level - 1]
    if (level > 0 && !parent) continue
    // CONC and CONT carry on the line above them, which was too long or had more than one line
    if (parent && (m[3] === 'CONC' || m[3] === 'CONT')) {
      parent.value += m[3] === 'CONT' ? `\n${value}` : value
      continue
    }
    last = { tag: m[3].toUpperCase(), xref: m[2], value, kids: [] }
    open.length = level
    open[level] = last
    if (parent) parent.kids.push(last)
    else top.push(last)
  }
  return top
}

const kids = (l: Line, ...tags: string[]) => l.kids.filter((k) => tags.includes(k.tag))
const kid = (l: Line | undefined, tag: string) => l?.kids.find((k) => k.tag === tag)
const text = (l: Line | undefined) => cleanText(l?.value ?? '')
/** A date as the file has it. GEDCOM 7 leaves the date itself empty when it does not fit, and puts the words in a PHRASE. */
const dateText = (l: Line | undefined) => l?.value.trim() || text(kid(l, 'PHRASE'))
/** The streets and town of an address, which some programs write only in parts */
const address = (l: Line | undefined) => text(l) || (l ? kids(l, 'ADR1', 'ADR2', 'ADR3', 'CITY', 'STAE', 'POST', 'CTRY').map(text).filter(Boolean).join(', ') : '')
/** Whether the owner marked a record or a fact as not for others */
const restricted = (l: Line) => /confidential|privacy/i.test(kid(l, 'RESN')?.value ?? '')
/** What a pointer such as "@I12@" points at */
const pointer = (l: Line | undefined) => /^@([^@\s]+)@$/.exec(l?.value.trim() ?? '')?.[1]

// ---- Dates ----

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const DAY = '(\\d{1,2})'
const MONTH = '(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?'
const YEAR = '(\\d{3,4})(?:/(\\d{2}|\\d{4}))?(\\s*b\\.?\\s?c\\.?e?\\.?)?'
const DAY_FIRST = new RegExp(`^(?:(?:${DAY}\\s+)?${MONTH}\\s+)?${YEAR}$`, 'i')
const MONTH_FIRST = new RegExp(`^${MONTH}\\s+${DAY},?\\s+${YEAR}$`, 'i')

/** One date as half of RootsMagic's code for it: the sign, the year, month and day, and "/" for a double date */
function half(date: string): string | undefined {
  const s = date.trim()
  // "3/26/1791" can only be March. "3/4/1791" is April or March depending on the country, so it is left as text.
  const n = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(s)
  if (n) {
    const [a, b] = [Number(n[1]), Number(n[2])]
    if (a > 12 === b > 12) return undefined
    return half(a > 12 ? `${a} ${MONTHS[b - 1]} ${n[3]}` : `${b} ${MONTHS[a - 1]} ${n[3]}`)
  }
  let m = DAY_FIRST.exec(s)
  if (!m) {
    m = MONTH_FIRST.exec(s)
    if (m) [m[1], m[2]] = [m[2], m[1]]
  }
  if (!m) return undefined
  const [, day = '', month = '', year, second, bc] = m
  if (Number(day) > 31) return undefined
  // "1750/51" is one year, counted from March and from January. Anything else after the stroke is not a date.
  if (second && Number(second) % 100 !== (Number(year) + 1) % 100) return undefined
  const mm = month ? MONTHS.indexOf(month.toLowerCase()) + 1 : 0
  return `${bc ? '-' : '+'}${year.padStart(4, '0')}${String(mm).padStart(2, '0')}${day.padStart(2, '0')}${second ? '/' : '.'}`
}

const NO_DATE = '+00000000.'
// A range's own dates may be approximate ("BET ABT 1846 AND 1859")
const APPROXIMATE = /^(?:abt|about|circa|ca|c|est|estimated|cal|calc|calculated)\b\.?\s*/i
// The word before a date, with RootsMagic's letter for it as a modifier (index 1) or a qualifier (index 12)
const WORDS: [RegExp, string, string][] = [
  [/^(?:abt|about|circa|ca|c|int)\b\.?\s*/i, '.', 'C'],
  [/^(?:est|estimated)\b\.?\s*/i, '.', 'E'],
  [/^(?:cal|calc|calculated)\b\.?\s*/i, '.', 'L'],
  [/^(?:bef|before)\b\.?\s*/i, 'B', '.'],
  [/^(?:aft|after)\b\.?\s*/i, 'A', '.'],
  [/^from\b\s*/i, 'F', '.'],
  [/^to\b\s*/i, 'T', '.'],
]
const RANGES: [RegExp, string][] = [
  [/^(?:bet|between)\b\.?\s+(.+?)(?:\s+(?:and|&)\s+|\s*[-–]\s*)(.+)$/i, '-'],
  [/^from\s+(.+?)\s+to\s+(.+)$/i, 'S'],
  [/^(\d{4})\s*[-–]\s*(\d{4})$/, '-'],
]

/**
 * A GEDCOM date. It is put into RootsMagic's code and read as one, so both kinds of file give the same dates and
 * a stored tree is read again when the rules change (`reparseDates`). What does not fit, such as "Easter 1802" or
 * a date in the Hebrew calendar, is kept as text.
 */
export function parseGedcomDate(value: string): GDate {
  const asText = () => parseRMDate(value.trim() && `T${value.replace(/@#D[^@]*@/, '').trim().replace(/^\((.*)\)$/, '$1')}`)
  // "INT 1850 (about the time of the fire)": the words are why, and the date is what is counted
  const s = value
    .replace(/@#D(?:GREGORIAN|JULIAN)@|\b(?:GREGORIAN|JULIAN)\b/gi, '')
    .replace(/^(\s*int\b.*?)\(.*\)\s*$/i, '$1')
    .trim()
  for (const [re, code] of RANGES) {
    const m = re.exec(s)
    if (!m) continue
    const [a, b] = [m[1], m[2]].map((d) => half(d.replace(APPROXIMATE, '')))
    const qualifier = APPROXIMATE.test(m[1]) || APPROXIMATE.test(m[2]) ? 'C' : '.'
    return a && b ? parseRMDate(`D${code}${a}${qualifier}${b}.`) : asText()
  }
  for (const [re, modifier, qualifier] of WORDS) {
    if (!re.test(s)) continue
    const a = half(s.replace(re, ''))
    return a ? parseRMDate(`D${modifier}${a}${qualifier}${NO_DATE}.`) : asText()
  }
  const a = half(s)
  return a ? parseRMDate(`D.${a}.${NO_DATE}.`) : asText()
}

// ---- Facts ----

// The names RootsMagic gives these facts, which are the ones the rest of the app looks for
const FACTS: Record<string, string> = {
  BIRT: 'Birth',
  DEAT: 'Death',
  BURI: 'Burial',
  CREM: 'Cremation',
  CHR: 'Christen',
  CHRA: 'Christen (adult)',
  BAPM: 'Baptism',
  BARM: 'Bar Mitzvah',
  BASM: 'Bas Mitzvah',
  BATM: 'Bas Mitzvah',
  BLES: 'Blessing',
  CONF: 'Confirmation',
  FCOM: 'First communion',
  ORDN: 'Ordination',
  ADOP: 'Adoption',
  NATU: 'Naturalization',
  EMIG: 'Emigration',
  IMMI: 'Immigration',
  CENS: 'Census',
  PROB: 'Probate',
  WILL: 'Will',
  GRAD: 'Graduation',
  RETI: 'Retirement',
  CAST: 'Caste',
  DSCR: 'Description',
  EDUC: 'Education',
  NATI: 'Nationality',
  OCCU: 'Occupation',
  PROP: 'Property',
  RELI: 'Religion',
  RESI: 'Residence',
  TITL: 'Title',
  BAPL: 'Baptism (LDS)',
  CONL: 'Confirmation (LDS)',
  ENDL: 'Endowment (LDS)',
  SLGC: 'Seal to parents (LDS)',
  SLGS: 'Seal to spouse (LDS)',
  MARR: 'Marriage',
  MARB: 'Marriage Bann',
  MARC: 'Marriage Contract',
  MARL: 'Marriage License',
  MARS: 'Marriage Settlement',
  ENGA: 'Engagement',
  DIV: 'Divorce',
  DIVF: 'Divorce filed',
  ANUL: 'Annulment',
  _MILT: 'Military',
  _MILI: 'Military',
  _SEPR: 'Separation',
  EVEN: 'Miscellaneous',
  FACT: 'Miscellaneous',
}

/** How a name that is not the person's main one is called. "Also known as" is what every alternate name is. */
const NAME_KINDS: Record<string, string> = { birth: 'birth name', immigrant: 'immigrant name', maiden: 'maiden name', married: 'married name', nickname: 'nickname' }

function tieOf(l: Line | undefined): ParentTie | undefined {
  const w = l?.value.trim().toLowerCase() ?? ''
  if (w.startsWith('seal')) return 'sealed'
  return (['adopted', 'step', 'foster', 'guardian', 'related'] as const).find((tie) => w.startsWith(tie))
}

/**
 * Numbers for what the file names in its own way. A plain "I12" keeps its 12. Anything else, such as the long
 * number that is a person's id at Ancestry, gives a number made from it: the id itself stays out of the tree,
 * and the same record has the same number in the next export, which is what an updated copy is known by.
 */
class Ids {
  private byKey = new Map<string, number>()
  private taken = new Set<number>()
  of(key: string): number {
    const known = this.byKey.get(key)
    if (known !== undefined) return known
    const plain = /^[A-Z]{0,4}0*(\d{1,7})$/i.exec(key)
    let id = plain ? Number(plain[1]) : 0
    if (!id) {
      let h = 0x811c9dc5
      for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 0x01000193)
      id = h >>> 1
    }
    while (!id || this.taken.has(id)) id = (id + 1) % 0x7fffffff
    this.taken.add(id)
    this.byKey.set(key, id)
    return id
  }
}

/** "N51.5" or "W0.12", or a plain signed number */
function degrees(value: string | undefined): number | undefined {
  const m = /^\s*([NSEW]?)\s*(-?\d+(?:\.\d+)?)\s*$/i.exec(value ?? '')
  return m ? Number(m[2]) * (/[SW]/i.test(m[1]) ? -1 : 1) : undefined
}

/** Where a picture the file names is stored, or undefined when it did not come with the file */
export type FindMedia = (file: string) => string | undefined

/**
 * Finds the file a GEDCOM means among those zipped with it. It names a picture by where it was on the owner's
 * computer, so the end of the path is matched, and then the name alone where only one file has it. GEDCOM 7
 * writes the path as a web address does ("my%20photo.jpg"), and a zip made on a Mac may spell "ë" as two characters.
 */
export function mediaFinder(names: string[]): FindMedia {
  const norm = (s: string) => s.replace(/\\/g, '/').normalize('NFC').toLowerCase()
  const last = (s: string) => s.slice(s.lastIndexOf('/') + 1)
  const byName = new Map<string, { name: string; path: string }[]>()
  for (const name of names) {
    const path = norm(name)
    const same = byName.get(last(path))
    if (same) same.push({ name, path })
    else byName.set(last(path), [{ name, path }])
  }
  const search = (wanted: string) => {
    const same = byName.get(last(wanted)) ?? []
    return (same.find(({ path }) => path === wanted || wanted.endsWith(`/${path}`) || path.endsWith(`/${wanted}`)) ?? (same.length === 1 ? same[0] : undefined))?.name
  }
  return (file) => {
    const found = search(norm(file))
    if (found || !file.includes('%')) return found
    try {
      return search(norm(decodeURIComponent(file)))
    } catch {
      // A "%" that is only part of the name
      return undefined
    }
  }
}

export function importGedcom(source: string, sourceName: string, findMedia: FindMedia = () => undefined): TreeData {
  const top = parseLines(source)
  const head = top.find((l) => l.tag === 'HEAD')
  if (!head) throw new Error('This file is not a GEDCOM file.')
  const records = new Map<string, Line>()
  for (const l of top) if (l.xref) records.set(l.xref, l)

  const people: Record<number, Person> = {}
  const families: Record<number, Family> = {}
  const events: Record<number, TreeEvent> = {}
  const places: Record<number, Place> = {}
  const sources: Record<number, Source> = {}
  const citations: Record<number, Citation> = {}
  const media: Record<number, Media> = {}
  const [personIds, familyIds, eventIds, placeIds, sourceIds, citationIds, mediaIds] = Array.from({ length: 7 }, () => new Ids())

  /** Notes kept with a line, written there or in a record of their own */
  const notes = (l: Line) =>
    kids(l, 'NOTE', 'SNOTE')
      .map((n) => text(records.get(pointer(n) ?? '') ?? n))
      .filter(Boolean)
      .join('\n\n')

  const placeId = (l: Line | undefined): number | undefined => {
    const name = text(l).replace(/,\s*$/, '')
    if (!name) return undefined
    const id = placeIds.of(`place ${name}`)
    places[id] ??= makePlace(id, name)
    const map = kid(l, 'MAP')
    const [lat, lng] = [degrees(kid(map, 'LATI')?.value), degrees(kid(map, 'LONG')?.value)]
    if (lat !== undefined && lng !== undefined && validCoords(lat, lng)) places[id].coords ??= [lat, lng]
    return id
  }

  /** The source a citation names: a record, or only words written in place of one */
  const sourceId = (l: Line): number => {
    const ref = pointer(l)
    const record = ref ? records.get(ref) : undefined
    const name = record ? text(kid(record, 'TITL')) || text(kid(record, 'ABBR')) : ref ? '' : text(l)
    const id = sourceIds.of(ref ?? `source ${name}`)
    if (!sources[id]) {
      sources[id] = { id, name: name || '(untitled source)', author: text(kid(record, 'AUTH')) || undefined, publisher: text(kid(record, 'PUBL')) || undefined, citationIds: [] }
      if (record) attach(record, { type: 'source', sourceId: id }, [])
    }
    return id
  }

  /** The citations kept with a line. One record cited for several facts is written out each time, and is one citation here. */
  const cited = (l: Line, pids: number[]): number[] => {
    const out = new Set<number>()
    for (const c of kids(l, 'SOUR')) {
      const sid = sourceId(c)
      const page = text(kid(c, 'PAGE')) || undefined
      // Written on the citation itself or under its DATA
      const within = (tag: string) => [c, ...kids(c, 'DATA').slice(0, 1)].flatMap((x) => kids(x, tag))
      const words = within('TEXT').map(text).filter(Boolean).join('\n\n')
      const links = within('WWW').map((w) => w.value.trim()).filter((u) => /^https?:\/\//i.test(u))
      const comments = notes(c)
      const id = citationIds.of(['citation', sid, page, words, comments, ...links].join('|'))
      if (!citations[id]) {
        citations[id] = { id, sourceId: sid, page, urls: links.map((url) => ({ name: '', url })) }
        if (words) citations[id].text = words
        if (comments) citations[id].comments = comments
        sources[sid].citationIds.push(id)
      }
      attach(c, { type: 'citation', citationId: id }, pids)
      out.add(id)
    }
    return [...out]
  }

  // A picture is numbered by the path the file gives it, which stays the same when the next export is zipped under another name
  const mediaIdOf = new Map<string, number>()
  // One picture may be on thousands of facts, so what it is already tied to is looked up and not searched for
  const tied = new Set<string>()
  const firstTime = (key: string) => !tied.has(key) && !!tied.add(key)
  /** The pictures kept with a line, where the file they name came along */
  const attach = (l: Line, link: Media['links'][number], pids: number[]) => {
    const primary = (o: Line) => (/^y/i.test(kid(o, '_PRIM')?.value ?? '') ? 0 : 1)
    for (const o of kids(l, 'OBJE').toSorted((a, b) => primary(a) - primary(b))) {
      const record = records.get(pointer(o) ?? '') ?? o
      for (const f of kids(record, 'FILE')) {
        const blobKey = findMedia(f.value.trim())
        if (!blobKey) continue
        const id = mediaIdOf.get(blobKey) ?? mediaIds.of(`media ${f.value.trim()}`)
        mediaIdOf.set(blobKey, id)
        const file = f.value.trim().split(/[\\/]/).pop()!
        const date = kid(record, 'DATE') ?? kid(record, '_DATE')
        const m = (media[id] ??= {
          id,
          file,
          blobKey,
          kind: mediaKind(file),
          caption: text(kid(f, 'TITL') ?? kid(record, 'TITL')),
          date: date ? parseGedcomDate(dateText(date)) : undefined,
          description: text(kid(record, '_DSCR')) || notes(record),
          personIds: [],
          links: [],
          category: 'other',
        })
        if (firstTime(`${id} ${JSON.stringify(link)}`)) m.links.push(link)
        for (const pid of pids) {
          if (!firstTime(`${id} ${pid}`)) continue
          m.personIds.push(pid)
          people[pid].mediaIds.push(id)
        }
      }
    }
  }

  const addEvents = (l: Line, ownerType: TreeEvent['ownerType'], ownerId: number, pids: number[]) => {
    const own: number[] = []
    // How often the very same fact has come up. Only a repeat is numbered, so a fact added in a later export leaves the ids of the others alone.
    const times = new Map<string, number>()
    for (const e of l.kids) {
      const name = FACTS[e.tag]
      if (!name) continue
      const kind = text(kid(e, 'TYPE'))
      const general = e.tag === 'EVEN' || e.tag === 'FACT'
      const when = dateText(kid(e, 'DATE'))
      const place = placeId(kid(e, 'PLAC'))
      // "DEAT Y" says only that it happened
      const said = /^y$/i.test(e.value.trim()) ? '' : text(e)
      const cause = text(kid(e, 'CAUS'))
      // The kind of fact is its name for a general one, and a detail of any other ("Civil" marriage)
      const details = [said, general ? '' : kind, cause && `Cause: ${cause}`].filter(Boolean).join('; ')
      const key = ['event', ownerType, ownerId, e.tag, kind, when, place, said].join('|')
      const repeat = times.get(key) ?? 0
      times.set(key, repeat + 1)
      const id = eventIds.of(repeat ? `${key}|${repeat}` : key)
      events[id] = {
        id,
        type: general && kind ? kind : name,
        ownerType,
        ownerId,
        date: parseGedcomDate(when),
        placeId: place,
        site: address(kid(e, 'ADDR')) || undefined,
        details,
        note: notes(e),
        citationIds: cited(e, pids),
      }
      // The facts of a person or family marked confidential as a whole go with them
      if (restricted(e) || restricted(l)) events[id].private = true
      attach(e, { type: 'event', eventId: id }, pids)
      own.push(id)
    }
    return own
  }

  // ---- People ----

  const individuals = top.filter((l) => l.tag === 'INDI' && l.xref)
  const personOf = new Map<string, Person>()
  for (const l of individuals) {
    const id = personIds.of(l.xref!)
    const sex = kid(l, 'SEX')?.value.trim().toUpperCase()
    const p = blankPerson(id, sex === 'M' || sex === 'F' ? sex : 'U')
    personOf.set(l.xref!, p)
    people[id] = p
  }
  for (const l of individuals) {
    const p = personOf.get(l.xref!)!
    kids(l, 'NAME').forEach((n, i) => {
      // "Ann Mary /Moss/ Jr.": the surname is between the strokes
      const [, before = '', between = '', after = ''] = /^([^/]*)(?:\/([^/]*)\/?)?(.*)$/s.exec(n.value) ?? []
      const prefix = text(kid(n, 'NPFX'))
      const suffix = text(kid(n, 'NSFX')) || cleanText(after)
      const surname = cleanText(between) || text(kid(n, 'SURN'))
      const lead = cleanText(before) || text(kid(n, 'GIVN'))
      const given = prefix && lead.startsWith(`${prefix} `) ? lead.slice(prefix.length + 1) : lead
      const full = [prefix, given, surname, suffix].filter(Boolean).join(' ')
      if (i === 0) {
        Object.assign(p, { given, surname, prefix, suffix, nickname: text(kid(n, 'NICK')), fullName: full || '(unnamed)' })
      } else if (full) {
        p.altNames.push(full)
        const kind = NAME_KINDS[text(kid(n, 'TYPE')).toLowerCase()]
        if (kind) (p.altNameKinds ??= {})[full] = kind
      }
    })
    p.note = notes(l)
    if (restricted(l)) p.private = true
    const fsId = (kid(l, '_FSFTID') ?? kid(l, '_FID'))?.value.trim().toUpperCase()
    if (fsId && FAMILYSEARCH_ID.test(fsId)) p.familySearchId = fsId
    // The picture chosen for the person comes before those of their facts and records
    attach(l, { type: 'person', personId: p.id }, [p.id])
    p.eventIds = addEvents(l, 'person', p.id, [p.id])
    for (const id of p.eventIds) {
      const slot = VITAL_SLOT[events[id].type as keyof typeof VITAL_SLOT]
      // The first of its kind is the one the owner prefers
      if (slot) p[slot] ??= id
    }
    p.citationIds = [...new Set([l, ...kids(l, 'NAME', 'SEX')].flatMap((x) => cited(x, [p.id])))]
  }

  // ---- Families ----

  for (const l of top) {
    if (l.tag !== 'FAM' || !l.xref) continue
    const id = familyIds.of(l.xref)
    const person = (x: Line | undefined) => personOf.get(pointer(x) ?? '')
    const [husbands, wives] = [kids(l, 'HUSB'), kids(l, 'WIFE')]
    // A couple written as two husbands or two wives takes both places
    const father = person(husbands[0] ?? wives[1])
    const mother = person(wives[0] ?? husbands[1])
    const f: Family = { id, fatherId: father?.id, motherId: mother?.id, childIds: [], eventIds: [], citationIds: [] }
    if (restricted(l)) f.private = true
    families[id] = f
    const couple = [...new Set([father, mother])].filter((p) => p !== undefined)
    for (const p of couple) p.spouseFamilyIds.push(id)
    for (const c of kids(l, 'CHIL')) {
      const p = person(c)
      if (!p || f.childIds.includes(p.id)) continue
      f.childIds.push(p.id)
      p.parentFamilyIds.push(id)
      const child = records.get(pointer(c)!)!
      const here = (x: Line) => pointer(x) === l.xref
      const both = tieOf(kid(kids(child, 'FAMC').find(here), 'PEDI'))
      // An adoption may be written only as a fact, which names the family and which of the couple adopted
      const adoption = kids(child, 'ADOP').flatMap((a) => kids(a, 'FAMC')).find(here)
      const by = kid(adoption, 'ADOP')?.value.trim().toUpperCase() || 'BOTH'
      const tieTo = (tag: string, side: string) => tieOf(kid(c, tag)) ?? both ?? (adoption && (by === 'BOTH' || by === side) ? 'adopted' : undefined)
      const tie = { father: tieTo('_FREL', 'HUSB'), mother: tieTo('_MREL', 'WIFE') }
      if (tie.father || tie.mother) (f.ties ??= {})[p.id] = tie
    }
    const pids = couple.map((p) => p.id)
    f.eventIds = addEvents(l, 'family', id, pids)
    f.citationIds = cited(l, pids)
    attach(l, { type: 'family', familyId: id }, pids)
  }

  markLiving({ people, families, events })
  applyMediaRules({ people, events, citations, sources, media })

  const program = text(kid(kid(head, 'SOUR'), 'NAME')) || text(kid(head, 'SOUR'))
  return {
    version: 1,
    importedAt: new Date().toISOString(),
    sourceName,
    dateRules: DATE_RULES,
    importRules: GEDCOM_RULES,
    program: program || 'GEDCOM',
    // The file does not say who the tree is about. Programs write the person it was begun with first.
    rootPersonId: individuals.length ? personOf.get(individuals[0].xref!)!.id : undefined,
    people,
    families,
    events,
    places,
    sources,
    citations,
    media,
  }
}

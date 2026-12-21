import type { Media, Person, TreeData } from './model'
import { latest } from './rmdate'
import { birthDate, deathDate } from './tree'

// What a picture in the tree is: a photograph of someone, a gravestone, or an
// image of a record, and for a record what it records (a baptism, a census…).
// RootsMagic only says what a picture is attached to, so this reads the words
// the tree gives it and the dates around it. It never looks at the picture.

/** The year photography became available. Nothing earlier is a photograph. */
export const FIRST_PHOTO_YEAR = 1839

/** What a record image records, in the order lists show them. */
export const RECORD_KINDS = [
  'Birth',
  'Baptism',
  'Marriage',
  'Death',
  'Burial',
  'Obituary',
  'Census',
  'Immigration',
  'Military',
  'Land',
  'Will or probate',
  'School',
  'Directory',
  'Newspaper',
  'Treaty or roll',
] as const
export type RecordKind = (typeof RECORD_KINDS)[number]

/** Name for one, and heading for several */
const LABELS: Record<RecordKind, [string, string]> = {
  Birth: ['Birth record', 'Birth records'],
  Baptism: ['Baptism record', 'Baptism records'],
  Marriage: ['Marriage record', 'Marriage records'],
  Death: ['Death record', 'Death records'],
  Burial: ['Burial record', 'Burial records'],
  Obituary: ['Obituary', 'Obituaries'],
  Census: ['Census', 'Census pages'],
  Immigration: ['Immigration record', 'Immigration records'],
  Military: ['Military record', 'Military records'],
  Land: ['Land record', 'Land records'],
  'Will or probate': ['Will or probate', 'Wills and probate'],
  School: ['School record', 'School records'],
  Directory: ['Directory', 'Directories'],
  Newspaper: ['Newspaper', 'Newspapers'],
  'Treaty or roll': ['Treaty or roll', 'Treaties and rolls'],
}

/** "Baptism record", "Census"… or plain "Record" when the kind isn't known. */
export const recordLabel = (kind?: RecordKind) => (kind ? LABELS[kind][0] : 'Record')

// Captions are full of names, so every pattern is a whole word that is rarely
// one: "will of" and not "Will", "page 3" and not "Page", "baptism" and not
// "Baptiste". English and French, the languages the app's date parser reads.
const KIND_WORDS: [RecordKind, RegExp][] = [
  ['Birth', /\bbirths?\b|\bnaissances?\b/i],
  ['Baptism', /\bbaptisms?\b|\bbaptismal\b|\bchristenings?\b|\bbapt[êe]mes?\b/i],
  ['Marriage', /\bmarriages?\b|\bmariages?\b|\bbanns\b/i],
  ['Death', /\bdeaths?\b|\bd[ée]c[èe]s\b/i],
  ['Burial', /\bburials?\b|\binterments?\b|\bs[ée]pultures?\b|\binhumations?\b/i],
  ['Obituary', /\bobituar(y|ies)\b|\bobit\b|\bn[ée]crologies?\b|\bfuneral (card|notice|program|programme)s?\b|\bmemorial cards?\b/i],
  ['Census', /\bcensus(es)?\b|\brecensements?\b|\benumeration\b/i],
  ['Immigration', /\bpassenger\b|\bcrew lists?\b|\bmanifests?\b|\bnaturali[sz]ation\b|\bimmigration\b|\bemigration\b|\bborder crossings?\b|\bpassports?\b/i],
  ['Military', /\bdraft (card|registration)s?\b|\benlistments?\b|\bmuster\b|\bpensions?\b|\bdischarge (paper|record|certificate)s?\b|\b(service|military) records?\b/i],
  ['Land', /\bdeeds?\b|\bland (grant|patent|record|entry|claim)s?\b|\bhomestead (claim|file|record|patent|application)s?\b|\bland ownership\b|\bplats\b|\bplat (map|book)s?\b|\btax (list|roll|record|assessment)s?\b/i],
  ['Will or probate', /\bprobate\b|\btestaments?\b|\blast will\b|\bwill of\b|\bestate (inventory|file|record|papers)\b/i],
  ['School', /\byearbooks?\b|\bschool (record|register|census)(es|s)?\b/i],
  ['Directory', /\bdirector(y|ies)\b|\bvoter (list|registration|roll)s?\b|\belectoral (roll|register)s?\b/i],
  ['Newspaper', /\bnewspapers?\b|\bclippings?\b|\bnews article\b/i],
  ['Treaty or roll', /\btreat(y|ies)\b|\bannuity\b|\b(tribal|indian|dawes|payment) rolls?\b/i],
]

/** Words for a record that don't say which kind. */
const RECORD_WORDS =
  /\b(records?|certificates?|certificats?|registers?|registres?|registry|index|documents?|transcripts?|transcriptions?|actes?|affidavits?|petitions?|licen[cs]es?|applications?|microfilm|ledgers?)\b|\bpage \d/i

/**
 * Words that say a picture attached to a person shows them, whatever else the
 * caption mentions: "wedding photo", "passport photo". A yearbook page counts,
 * since it is nearly always kept for the portrait on it.
 */
const PHOTO_WORDS = /\b(photos?|photographs?|portraits?|pictures?|snapshots?|headshots?|tintypes?|daguerreotypes?|cabinet cards?|wedding|yearbooks?)\b/i

const GRAVE_WORDS =
  /\b(head|grave|tomb)stones?\b|\bgrave\b|\bgrave ?markers?\b|\btomb\b|\bcemeter(y|ies)\b|\bfind ?a ?grave\b|\bpierres? tombales?\b|\bcimeti[èe]res?\b|\bburial plots?\b|\bmausoleums?\b|\bmemorial (stone|plaque)s?\b/i

/** RootsMagic fact names that the caption words don't cover. */
const FACT_KINDS: Record<string, RecordKind> = {
  christen: 'Baptism',
  cremation: 'Burial',
  will: 'Will or probate',
  military: 'Military',
}

/** The kind of record a caption or source title speaks of: the first one it names. */
export function recordKindIn(text: string): RecordKind | undefined {
  let best: RecordKind | undefined
  let at = Infinity
  for (const [kind, re] of KIND_WORDS) {
    const i = text.search(re)
    if (i >= 0 && i < at) {
      at = i
      best = kind
    }
  }
  return best
}

/** Whether a caption describes an image of a record and not a photograph. */
export const captionIsRecord = (text: string) => !PHOTO_WORDS.test(text) && (RECORD_WORDS.test(text) || recordKindIn(text) !== undefined)

/** Whether a caption describes a gravestone or a cemetery. */
export const captionIsGravestone = (text: string) => GRAVE_WORDS.test(text)

/** The record kind a fact such as "Baptism" or "Christen" belongs to. */
const factKind = (type: string): RecordKind | undefined => FACT_KINDS[type.toLowerCase()] ?? recordKindIn(type)

type Rulable = Pick<TreeData, 'people' | 'events' | 'citations' | 'sources' | 'media'>

/** True when the person was dead before anyone could have photographed them. */
function diedBeforePhotography(t: Rulable, p: Person) {
  const tree = t as TreeData
  const death = latest(deathDate(tree, p))
  if (death !== undefined) return death < FIRST_PHOTO_YEAR
  const birth = latest(birthDate(tree, p))
  return birth !== undefined && birth < FIRST_PHOTO_YEAR - 100
}

const title = (m: Media) => m.caption || m.file.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ')

/**
 * Work out every picture's category, and for records what they record. Run at
 * import and again each time a tree is opened, so trees and packs made before a
 * rule existed get it too. A picture someone set by hand (`chosen`) is left alone.
 *
 * - Attached to a citation or source: a record. Its kind comes from the
 *   caption, then the source title, then the one kind of fact the citation backs.
 * - Attached to a person, family or event: a record when the caption says so,
 *   when it is dated before photography, or when everyone it is attached to died
 *   before photography. A gravestone stays a photo but is never a profile picture.
 */
export function applyMediaRules(t: Rulable) {
  // The kinds of fact each citation backs
  const backs = new Map<number, Set<RecordKind>>()
  for (const e of Object.values(t.events)) {
    const kind = factKind(e.type)
    if (!kind) continue
    for (const c of e.citationIds) backs.set(c, (backs.get(c) ?? new Set()).add(kind))
  }
  for (const m of Object.values(t.media)) {
    // A choice is kept only if it is one a person could have made: a pack is someone else's file
    if (m.chosen && m.kind === 'image' && (m.category === 'portrait' || m.category === 'record') && (m.recordOf === undefined || RECORD_KINDS.includes(m.recordOf))) continue
    delete m.chosen
    delete m.recordOf
    delete m.gravestone
    if (m.kind === 'document') {
      m.category = 'document'
      continue
    }
    const text = title(m)
    const types = new Set(m.links.map((l) => l.type))
    if (types.has('citation') || types.has('source')) {
      m.category = 'record'
      let kind = recordKindIn(text)
      for (const l of m.links) {
        if (kind) break
        const source = l.type === 'source' ? t.sources[l.sourceId] : l.type === 'citation' ? t.sources[t.citations[l.citationId]?.sourceId] : undefined
        if (source) kind = recordKindIn(source.name)
      }
      if (!kind) {
        const kinds = new Set(m.links.flatMap((l) => (l.type === 'citation' ? [...(backs.get(l.citationId) ?? [])] : [])))
        if (kinds.size === 1) kind = [...kinds][0]
      }
      if (kind) m.recordOf = kind
    } else if (types.has('person') || types.has('family') || types.has('event')) {
      m.category = 'portrait'
      if (captionIsGravestone(text)) {
        m.gravestone = true
      } else if (PHOTO_WORDS.test(text)) {
        // Named as a photograph
      } else if (captionIsRecord(text)) {
        m.category = 'record'
        const kind = recordKindIn(text)
        if (kind) m.recordOf = kind
      } else {
        const dated = latest(m.date)
        const people = m.personIds.map((id) => t.people[id]).filter(Boolean)
        if ((dated !== undefined && dated < FIRST_PHOTO_YEAR) || (people.length > 0 && people.every((p) => diedBeforePhotography(t, p)))) {
          m.category = 'record'
          // Attached to one kind of fact, such as a baptism: that is what it records
          const kinds = new Set(m.links.flatMap((l) => (l.type === 'event' && t.events[l.eventId] ? [factKind(t.events[l.eventId].type)] : [])).filter(Boolean))
          if (kinds.size === 1) m.recordOf = [...kinds][0]
        }
      }
    } else {
      m.category = 'other'
    }
  }
}

/** What a person can say a picture is, overriding the rules. */
export type MediaChoice = 'photo' | 'gravestone' | 'record' | RecordKind
export const MEDIA_CHOICES: MediaChoice[] = ['photo', 'gravestone', ...RECORD_KINDS, 'record']

export const isMediaChoice = (v: unknown): v is MediaChoice => MEDIA_CHOICES.includes(v as MediaChoice)

/** What a picture currently counts as, in the terms a person can choose from. */
export function choiceOf(m: Media): MediaChoice | undefined {
  if (m.kind !== 'image' || m.category === 'document' || m.category === 'other') return undefined
  if (m.category === 'record') return m.recordOf ?? 'record'
  return m.gravestone ? 'gravestone' : 'photo'
}

export const choiceLabel = (c: MediaChoice) => (c === 'photo' ? 'Photo' : c === 'gravestone' ? 'Gravestone' : c === 'record' ? 'Other record' : recordLabel(c))

/** A copy of the picture set to what a person chose. `chosen` keeps the rules from changing it back, here and in a pack made from the tree. */
export function withChoice(m: Media, choice: MediaChoice): Media {
  const { recordOf: _recordOf, gravestone: _gravestone, ...rest } = m
  if (choice === 'photo') return { ...rest, category: 'portrait', chosen: true }
  if (choice === 'gravestone') return { ...rest, category: 'portrait', gravestone: true, chosen: true }
  if (choice === 'record') return { ...rest, category: 'record', chosen: true }
  return { ...rest, category: 'record', recordOf: choice, chosen: true }
}

/** The tree with a person's choices applied. The same object when there are none. */
export function withChoices<T extends Pick<TreeData, 'media'>>(t: T, choices: Record<number, MediaChoice>): T {
  let media: TreeData['media'] | undefined
  for (const [id, choice] of Object.entries(choices)) {
    const m = t.media[Number(id)]
    if (!m || !isMediaChoice(choice) || choiceOf(m) === undefined) continue
    media ??= { ...t.media }
    media[m.id] = withChoice(m, choice)
  }
  return media ? { ...t, media } : t
}

/** Short name for what a picture is: "Photo", "Gravestone", "Baptism record"… */
export function mediaLabel(m: Media) {
  if (m.category === 'record') return recordLabel(m.recordOf)
  if (m.category === 'document') return 'Document'
  if (m.category === 'other') return 'Unattached'
  return m.gravestone ? 'Gravestone' : 'Photo'
}

/** Heading for a group of pictures of the same kind, and where that group sorts. */
export function mediaGroup(m: Media): { title: string; order: number } {
  if (m.category === 'record') return m.recordOf ? { title: LABELS[m.recordOf][1], order: 2 + RECORD_KINDS.indexOf(m.recordOf) } : { title: 'Other records', order: 50 }
  if (m.category === 'document') return { title: 'Documents', order: 51 }
  if (m.category === 'other') return { title: 'Unattached', order: 52 }
  return m.gravestone ? { title: 'Gravestones', order: 1 } : { title: 'Photos', order: 0 }
}

/** Whether a picture may stand for a person's face. */
export const isPortrait = (m: Media) => m.kind === 'image' && m.category === 'portrait' && !m.gravestone

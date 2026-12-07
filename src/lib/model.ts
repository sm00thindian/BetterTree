// Normalized, app-facing model of a family tree. Produced once at import time
// (see rmimport.ts) and persisted to IndexedDB as plain JSON.

export type Sex = 'M' | 'F' | 'U'

export type DateModifier =
  | 'exact'
  | 'about'
  | 'estimated'
  | 'calculated'
  | 'before'
  | 'after'
  | 'between'
  | 'from'
  | 'text'

export interface GDate {
  raw: string
  /** Human readable rendering, e.g. "abt. 12 Mar 1850" */
  display: string
  year?: number
  month?: number
  day?: number
  /** Second date for ranges ("between X and Y") */
  year2?: number
  modifier: DateModifier
  /** Language hint when the date was free text (e.g. "fr" for "8 Août 1765") */
  lang?: 'fr' | 'es' | 'en'
  /** Fractional year for sorting/plotting */
  sort?: number
}

export interface Person {
  id: number
  sex: Sex
  given: string
  surname: string
  prefix: string
  suffix: string
  nickname: string
  fullName: string
  altNames: string[]
  living: boolean
  note: string
  parentFamilyIds: number[]
  spouseFamilyIds: number[]
  eventIds: number[]
  mediaIds: number[]
  citationIds: number[]
  birthEventId?: number
  deathEventId?: number
  burialEventId?: number
}

export interface Family {
  id: number
  fatherId?: number
  motherId?: number
  childIds: number[]
  eventIds: number[]
  citationIds: number[]
}

export interface TreeEvent {
  id: number
  type: string
  ownerType: 'person' | 'family'
  ownerId: number
  date: GDate
  placeId?: number
  site?: string
  details: string
  note: string
  citationIds: number[]
}

export interface Place {
  id: number
  name: string
  parts: string[]
  /** Best-effort country inferred from the place text */
  country?: string
  /** Grouping key that collapses spelling variants of the same locality */
  key: string
}

export interface Source {
  id: number
  name: string
  author?: string
  publisher?: string
  citationIds: number[]
}

export interface Citation {
  id: number
  sourceId: number
  page?: string
  urls: { name: string; url: string }[]
}

export interface Media {
  id: number
  file: string
  /** Name of the file inside the .rmbackup `media/` folder (md5 of the original path) */
  blobKey?: string
  kind: 'image' | 'document'
  caption: string
  date?: GDate
  description: string
  personIds: number[]
}

export interface TreeData {
  version: 1
  importedAt: string
  sourceName: string
  rootPersonId?: number
  people: Record<number, Person>
  families: Record<number, Family>
  events: Record<number, TreeEvent>
  places: Record<number, Place>
  sources: Record<number, Source>
  citations: Record<number, Citation>
  media: Record<number, Media>
}

// Normalized, app-facing model of a family tree. Produced once at import time
// (see rmimport.ts) and persisted to IndexedDB as plain JSON.

import type { RecordKind } from './mediakind'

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
  /** For a quarter date ("Q2 1845"), which quarter: such a date names no month */
  quarter?: number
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
  /** What kind of name an alternate name is, where RootsMagic says: "married name", "nickname"… Keyed by the name, and only for `altNames`. */
  altNameKinds?: Record<string, string>
  /** Web links the owner keeps with the person in RootsMagic */
  urls?: WebLink[]
  /** Alternate names marked private in RootsMagic: shown to the owner, and left out of a pack unless they choose to include them */
  privateNames?: string[]
  /** The citations of those names. Each is in `citationIds` too, and is taken out of a pack with the names. */
  privateCitationIds?: number[]
  living: boolean
  /** Marked confidential as a whole, as a GEDCOM file can: a pack keeps only their place in the tree unless the owner includes it */
  private?: boolean
  note: string
  parentFamilyIds: number[]
  spouseFamilyIds: number[]
  eventIds: number[]
  mediaIds: number[]
  citationIds: number[]
  /** Facts of someone else's that this person takes part in (RootsMagic's shared facts). Disproven facts are not among them. */
  sharedEventIds?: number[]
  /** The person's id in the FamilySearch Family Tree, when RootsMagic has them linked */
  familySearchId?: string
  birthEventId?: number
  deathEventId?: number
  burialEventId?: number
}

/** How a child is tied to a parent when it is not by birth, from RootsMagic's parents list */
export type ParentTie = 'adopted' | 'step' | 'foster' | 'related' | 'guardian' | 'sealed'

export interface Family {
  id: number
  fatherId?: number
  motherId?: number
  childIds: number[]
  /** By child id: the tie to each parent, for a child who is not theirs by birth. A child not listed is theirs by birth. */
  ties?: Record<number, { father?: ParentTie; mother?: ParentTie }>
  /** Marked confidential as a whole: its facts, records and pictures are left out of a pack unless the owner includes them */
  private?: boolean
  eventIds: number[]
  citationIds: number[]
}

/** What the tree's owner has concluded about a fact, from RootsMagic's Proof setting */
export type Proof = 'proven' | 'disproven' | 'disputed' | 'proposed'

export interface TreeEvent {
  id: number
  type: string
  ownerType: 'person' | 'family'
  ownerId: number
  date: GDate
  placeId?: number
  /** The place detail: a cemetery, church or address within the place */
  site?: string
  details: string
  note: string
  citationIds: number[]
  /** Marked private in RootsMagic: shown to the owner, and left out of a pack unless they choose to include it */
  private?: true
  proof?: Proof
  /**
   * Where RootsMagic sorts the fact, with `sort` a fractional year like `GDate.sort`. Set only when that is not
   * what the date itself gives: the owner placed an undated fact, or moved one. Order facts with `factOrder` in tree.ts.
   */
  sortDate?: { year: number; month?: number; day?: number; sort: number }
  /** Who else takes part in the fact, and as what (RootsMagic's shared facts) */
  shared?: FactShare[]
}

/** One person a fact is shared with: someone in the tree, or only a name when they are not in it */
export interface FactShare {
  personId?: number
  name?: string
  /** "Witness", "Head", "Godparent"… as the tree calls it */
  role: string
}

export interface PlaceGeo {
  lat: number
  lng: number
  label: string
  country?: string
  state?: string
  wikipedia?: string
  wikidata?: string
  approximate?: boolean
}

export interface Place {
  id: number
  name: string
  parts: string[]
  /** Best-effort country inferred from the place text */
  country?: string
  /** Grouping key that collapses spelling variants of the same locality */
  key: string
  /** Baked-in geocode (published packs include these so visitors needn't geocode) */
  geo?: PlaceGeo | null
  /** Latitude and longitude the owner gave the place in RootsMagic. It is shown there whatever a lookup finds (`coords` in TreeContext). */
  coords?: [number, number]
  /** Web links the owner keeps with the place in RootsMagic */
  urls?: WebLink[]
}

/** A web link kept in RootsMagic. Only http and https addresses are read. */
export interface WebLink {
  name: string
  url: string
  /** The place detail (a cemetery, church or address) a place's link is kept with, when it is not the place's own. Such a link goes out of a pack when only a private fact was at that detail. */
  site?: string
}

export interface Source {
  id: number
  name: string
  author?: string
  publisher?: string
  citationIds: number[]
  /** Web links kept with the source itself: where it is online, as against one record in it */
  urls?: WebLink[]
}

export interface Citation {
  id: number
  sourceId: number
  page?: string
  /** What the record says, as the owner copied it out (RootsMagic's research note) */
  text?: string
  /** The owner's own comments on the citation */
  comments?: string
  urls: WebLink[]
}

/** What a media item is attached to in RootsMagic, which explains why it exists. An `event` may be a disproven fact. */
export type MediaLink =
  // `privateName` when the picture is filed under a name of theirs that is marked private: it goes with the name
  | { type: 'person'; personId: number; privateName?: true }
  | { type: 'family'; familyId: number }
  | { type: 'event'; eventId: number }
  | { type: 'citation'; citationId: number }
  | { type: 'source'; sourceId: number }
  // `site` when the picture is of a place detail (a cemetery, church or address), filed under the detail's place
  | { type: 'place'; placeId: number; site?: string }

export interface Media {
  id: number
  file: string
  /** Name of the file inside the .rmbackup `media/` folder (md5 of the original path) */
  blobKey?: string
  /** Key of a small preview image, generated at import */
  thumbKey?: string
  kind: 'image' | 'document'
  caption: string
  date?: GDate
  description: string
  /** Everyone this item relates to: directly, through events/families, or through the citations it illustrates */
  personIds: number[]
  links: MediaLink[]
  /** Heuristic category used to group the gallery (see `applyMediaRules` in mediakind.ts) */
  category: 'portrait' | 'record' | 'document' | 'other'
  /** For a record, what it records: a baptism, a census… Unset when that isn't known. */
  recordOf?: RecordKind
  /** A photo of a gravestone or cemetery: shown with the photos, never used as someone's picture */
  gravestone?: true
  /** Someone set what this is by hand, so the rules leave it alone. Travels in a pack. */
  chosen?: true
}

export interface TreeData {
  version: 1
  /** Stable id of this tree on this device / in a published pack */
  id?: string
  importedAt: string
  sourceName: string
  /** Which version of the date rules (`DATE_RULES` in rmdate.ts) the stored dates were read with */
  dateRules?: number
  /** Which version of the importer (`IMPORT_RULES` or, for a GEDCOM file, `GEDCOM_RULES` in importing.ts) read the file. Unset on a tree stored before there was one. */
  importRules?: number
  /** The RootsMagic that wrote the backup: 12 for RootsMagic 12 */
  rootsMagic?: number
  /** The program or site that wrote the file, when the tree came from a GEDCOM file and not from RootsMagic */
  program?: string
  rootPersonId?: number
  people: Record<number, Person>
  families: Record<number, Family>
  events: Record<number, TreeEvent>
  /**
   * Facts the owner marked disproven. They are kept so a person's page can show them as such, and kept out of
   * `events` and out of every `eventIds` list so that nothing is worked out from them.
   */
  disproven?: Record<number, TreeEvent>
  places: Record<number, Place>
  sources: Record<number, Source>
  citations: Record<number, Citation>
  media: Record<number, Media>
}

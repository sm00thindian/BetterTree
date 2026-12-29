import type { Database } from 'sql.js'
import type { Citation, Family, Media, ParentTie, Person, Place, Proof, Source, TreeData, TreeEvent, WebLink } from './model'
import { DATE_RULES, decodeSortDate, parseRMDate, sortsAsDated } from './rmdate'
import { inferCountry, placeKey, splitPlace } from './places'
import { cleanText } from './text'
import { minOf } from './stats'
import { applyMediaRules } from './mediakind'
import { VITAL_SLOT } from './tree'

/**
 * Raise this when the importer keeps something from the backup that it did not before, so a stored tree can be
 * told from one that has it. 2 is the first stamp there was, and the first to keep private and proof marks,
 * so a tree with no stamp has none of them (`knowsPrivate` in privacy.ts). 3 keeps shared facts, sort dates,
 * the owner's coordinates for a place, a citation's research note and comments, and FamilySearch links. 4 keeps
 * the kind of each alternate name, a picture filed under one, the web links of people and places, and which
 * RootsMagic wrote the file.
 */
export const IMPORT_RULES = 4

// A person's id in the FamilySearch Family Tree, such as "KWCJ-RN4"
const FAMILYSEARCH_ID = /^[A-Z0-9]{4}-[A-Z0-9]{3,4}$/

/** File extension to MIME type for the media BetterTree can show. The image entries also decide what counts as a picture. */
export const MEDIA_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  // JPEGs under the names Windows and some sites save them with
  jpe: 'image/jpeg',
  jfif: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  bmp: 'image/bmp',
  htm: 'text/html',
  html: 'text/html',
  pdf: 'application/pdf',
}

// Converts a RootsMagic (.rmtree, SQLite) database into TreeData.
//
// RootsMagic declares many text columns with a custom `RMNOCASE` collation that
// only RootsMagic registers. Any ORDER BY / comparison on those columns throws
// "no such collation sequence", so every query here selects raw columns with no
// text predicates, and all sorting/filtering happens in JS.

type Row = Record<string, unknown>

function rows(db: Database, sql: string): Row[] {
  const stmt = db.prepare(sql)
  const out: Row[] = []
  try {
    while (stmt.step()) out.push(stmt.getAsObject() as Row)
  } finally {
    stmt.free()
  }
  return out
}

/**
 * Every row of a table, with whichever of the asked-for columns the file has. RootsMagic has added tables and
 * columns over the years, so one that is missing reads as empty and an older file still opens.
 */
function select(db: Database, table: string, columns: string[], asText: string[] = []): Row[] {
  const has = new Set(rows(db, `PRAGMA table_info(${table})`).map((r) => str(r.name)))
  // A 64-bit number does not fit the numbers sql.js gives back, so such a column is asked for as text
  const found = [...columns, ...asText].filter((c) => has.has(c)).map((c) => (asText.includes(c) ? `CAST(${c} AS TEXT) AS ${c}` : c))
  return found.length ? rows(db, `SELECT ${found.join(', ')} FROM ${table}`) : []
}

const str = (v: unknown) => (v == null ? '' : v instanceof Uint8Array ? new TextDecoder().decode(v) : String(v))
const num = (v: unknown) => (v == null ? 0 : Number(v))

function xmlField(xml: string, field: string): string | undefined {
  const re = new RegExp(`<Name>${field}</Name>\\s*<Value>([^]*?)</Value>`, 'i')
  const m = re.exec(xml)
  return m ? cleanText(m[1]) : undefined
}

/** A name as RootsMagic stores one, in NameTable or for a witness who is not in the tree */
const nameOf = (r: Row) => [r.Prefix, r.Given, r.Surname, r.Suffix].map((part) => cleanText(str(part))).filter(Boolean).join(' ')

// ChildTable.RelFather and RelMother. 0 is birth and 7 is unknown, which is read as birth.
const PARENT_TIES: Record<number, ParentTie> = { 1: 'adopted', 2: 'step', 3: 'foster', 4: 'related', 5: 'guardian', 6: 'sealed' }

// NameTable.NameType. 0 is not set and 1 is "also known as", which every alternate name is. 5 and 6 were checked
// against a file made in RootsMagic 12; the rest are as the community's data dictionary lists them.
const NAME_KINDS: Record<number, string> = { 2: 'birth name', 3: 'immigrant name', 4: 'maiden name', 5: 'married name', 6: 'nickname', 7: 'other spelling' }

const webLink = (r: Row): WebLink | undefined => (/^https?:\/\//i.test(str(r.URL)) ? { name: cleanText(str(r.Name)), url: str(r.URL) } : undefined)

// EventTable.Proof. 0 is blank.
const PROOFS: Record<number, Proof> = { 1: 'proven', 2: 'disproven', 3: 'disputed', 4: 'proposed' }

/** The key RootsMagic uses for media inside a .rmbackup: upper-case md5 of "<MediaPath>\<MediaFile>". */
export type MediaKeyFn = (path: string, file: string) => string

export function importRootsMagic(db: Database, sourceName: string, mediaKey: MediaKeyFn): TreeData {
  // A missing table reads as empty, so a database that is not RootsMagic's would otherwise open as an empty tree,
  // and one from version 7 or earlier, which kept each citation's owner in CitationTable, with every source cut loose
  const hasTable = (table: string) => rows(db, `PRAGMA table_info(${table})`).length > 0
  if (!hasTable('PersonTable')) throw new Error('This file is not a RootsMagic database.')
  if (!hasTable('CitationLinkTable')) throw new Error('This database is from RootsMagic 7 or earlier, which is not supported. Open it in RootsMagic 8 or later and make a backup there.')
  const people: Record<number, Person> = {}
  const families: Record<number, Family> = {}
  const events: Record<number, TreeEvent> = {}
  const disproven: Record<number, TreeEvent> = {}
  const places: Record<number, Place> = {}
  const sources: Record<number, Source> = {}
  const citations: Record<number, Citation> = {}
  const media: Record<number, Media> = {}

  for (const r of select(db, 'PersonTable', ['PersonID', 'Sex', 'Living', 'Note'])) {
    const id = num(r.PersonID)
    const sex = num(r.Sex)
    people[id] = {
      id,
      sex: sex === 0 ? 'M' : sex === 1 ? 'F' : 'U',
      given: '',
      surname: '',
      prefix: '',
      suffix: '',
      nickname: '',
      fullName: '(unnamed)',
      altNames: [],
      living: num(r.Living) === 1,
      note: cleanText(str(r.Note)),
      parentFamilyIds: [],
      spouseFamilyIds: [],
      eventIds: [],
      mediaIds: [],
      citationIds: [],
    }
  }

  const nameOwner = new Map<number, number>()
  const privateNameIds = new Set<number>()
  for (const r of select(db, 'NameTable', ['NameID', 'OwnerID', 'Surname', 'Given', 'Prefix', 'Suffix', 'Nickname', 'IsPrimary', 'IsPrivate', 'NameType'])) {
    const p = people[num(r.OwnerID)]
    if (!p) continue
    nameOwner.set(num(r.NameID), p.id)
    const given = cleanText(str(r.Given))
    const surname = cleanText(str(r.Surname))
    const full = nameOf(r)
    if (num(r.IsPrimary) === 1) {
      p.given = given
      p.surname = surname
      p.prefix = cleanText(str(r.Prefix))
      p.suffix = cleanText(str(r.Suffix))
      p.nickname = cleanText(str(r.Nickname))
      p.fullName = full || '(unnamed)'
    } else if (num(r.IsPrivate) === 1) {
      privateNameIds.add(num(r.NameID))
      if (full) (p.privateNames ??= []).push(full)
    } else if (full) {
      p.altNames.push(full)
      const kind = NAME_KINDS[num(r.NameType)]
      if (kind) (p.altNameKinds ??= {})[full] = kind
    }
  }

  for (const r of select(db, 'FamilyTable', ['FamilyID', 'FatherID', 'MotherID'])) {
    const id = num(r.FamilyID)
    const fatherId = num(r.FatherID) || undefined
    const motherId = num(r.MotherID) || undefined
    families[id] = { id, fatherId, motherId, childIds: [], eventIds: [], citationIds: [] }
    for (const pid of [fatherId, motherId]) if (pid && people[pid]) people[pid].spouseFamilyIds.push(id)
  }

  const childRows = select(db, 'ChildTable', ['ChildID', 'FamilyID', 'ChildOrder', 'RelFather', 'RelMother']).sort(
    (a, b) => num(a.ChildOrder) - num(b.ChildOrder),
  )
  for (const r of childRows) {
    const f = families[num(r.FamilyID)]
    const p = people[num(r.ChildID)]
    if (!f || !p) continue
    f.childIds.push(p.id)
    p.parentFamilyIds.push(f.id)
    const father = PARENT_TIES[num(r.RelFather)]
    const mother = PARENT_TIES[num(r.RelMother)]
    if (father || mother) (f.ties ??= {})[p.id] = { father, mother }
  }

  // PlaceType 0 is a place, 2 is a place detail (a cemetery, church or address) under the place in MasterID,
  // and 1 is one of the LDS temples every RootsMagic file is seeded with, named "ABBR - Temple name"
  const details = new Map<number, { name: string; masterId: number }>()
  const temples = new Map<number, string>()
  for (const r of select(db, 'PlaceTable', ['PlaceID', 'PlaceType', 'Name', 'MasterID', 'Latitude', 'Longitude'])) {
    const id = num(r.PlaceID)
    const name = cleanText(str(r.Name)).replace(/,\s*$/, '')
    const type = num(r.PlaceType)
    if (type === 0) {
      places[id] = { id, name, parts: splitPlace(name), country: inferCountry(name), key: placeKey(name) }
      // Stored as whole numbers, ten million to the degree. Both at zero means none were given.
      const [lat, lng] = [num(r.Latitude) / 1e7, num(r.Longitude) / 1e7]
      if ((lat || lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) places[id].coords = [lat, lng]
    } else if (type === 2) details.set(id, { name, masterId: num(r.MasterID) })
    else if (type === 1) temples.set(id, name.replace(/^[A-Z0-9]+ - /, ''))
  }
  /** The place an id stands for: itself, or the place a detail belongs to */
  const placeOf = (id: number) => {
    if (places[id]) return id
    const master = details.get(id)?.masterId
    return master && places[master] ? master : undefined
  }

  const factNames = new Map<number, string>()
  for (const r of select(db, 'FactTypeTable', ['FactTypeID', 'Name'])) factNames.set(num(r.FactTypeID), str(r.Name))

  for (const r of select(db, 'EventTable', ['EventID', 'EventType', 'OwnerType', 'OwnerID', 'PlaceID', 'SiteID', 'Date', 'IsPrimary', 'IsPrivate', 'Proof', 'Details', 'Note'], ['SortDate'])) {
    const id = num(r.EventID)
    const ownerType = num(r.OwnerType) === 1 ? 'family' : 'person'
    const ownerId = num(r.OwnerID)
    const ev: TreeEvent = {
      id,
      type: factNames.get(num(r.EventType)) ?? 'Event',
      ownerType,
      ownerId,
      date: parseRMDate(str(r.Date)),
      placeId: placeOf(num(r.PlaceID)) ?? placeOf(num(r.SiteID)),
      // An ordinance's temple is stored as its place
      site: details.get(num(r.SiteID))?.name ?? temples.get(num(r.PlaceID)),
      details: cleanText(str(r.Details)),
      note: cleanText(str(r.Note)),
      citationIds: [],
    }
    if (num(r.IsPrivate) === 1) ev.private = true
    // RootsMagic works the sort date out from the date, so it is kept only where it says something else
    const sorted = decodeSortDate(str(r.SortDate))
    if (sorted && !sortsAsDated(sorted, ev.date)) ev.sortDate = sorted
    if (PROOFS[num(r.Proof)]) ev.proof = PROOFS[num(r.Proof)]
    // A disproven fact is kept apart, so it is neither a person's birth or death nor anything else that is counted
    if (ev.proof === 'disproven') {
      disproven[id] = ev
      continue
    }
    events[id] = ev
    if (ownerType === 'family') {
      families[ownerId]?.eventIds.push(id)
      continue
    }
    const p = people[ownerId]
    if (!p) continue
    p.eventIds.push(id)
    const primary = num(r.IsPrimary) === 1
    const slot = VITAL_SLOT[ev.type as keyof typeof VITAL_SLOT]
    if (slot && (p[slot] === undefined || primary)) p[slot] = id
  }

  // Shared facts: who else takes part in a fact, in the role its fact type gives them. PersonID 0 is someone who
  // is not in the tree, known only by the name typed in.
  const roles = new Map<number, string>()
  for (const r of select(db, 'RoleTable', ['RoleID', 'RoleName'])) roles.set(num(r.RoleID), cleanText(str(r.RoleName)))
  const shares = select(db, 'WitnessTable', ['EventID', 'PersonID', 'WitnessOrder', 'Role', 'Given', 'Surname', 'Prefix', 'Suffix']).sort((a, b) => num(a.WitnessOrder) - num(b.WitnessOrder))
  for (const r of shares) {
    const id = num(r.EventID)
    const ev = events[id] ?? disproven[id]
    if (!ev) continue
    const role = roles.get(num(r.Role)) || 'Witness'
    const p = people[num(r.PersonID)]
    if (!p) {
      const name = nameOf(r)
      if (name && num(r.PersonID) === 0) (ev.shared ??= []).push({ name, role })
      continue
    }
    const owner = ev.ownerType === 'person' ? ev.ownerId === p.id : [families[ev.ownerId]?.fatherId, families[ev.ownerId]?.motherId].includes(p.id)
    if (owner) continue
    ;(ev.shared ??= []).push({ personId: p.id, role })
    // A disproven fact is nobody's, so it is not among the facts a person takes part in
    if (events[id] && !p.sharedEventIds?.includes(id)) (p.sharedEventIds ??= []).push(id)
  }

  for (const r of select(db, 'FamilySearchTable', ['LinkType', 'rmID', 'fsID'])) {
    // LinkType 0 is a person, as in AncestryTable
    const p = people[num(r.rmID)]
    const fsId = str(r.fsID).trim().toUpperCase()
    if (p && num(r.LinkType) === 0 && FAMILYSEARCH_ID.test(fsId)) p.familySearchId = fsId
  }

  for (const r of select(db, 'SourceTable', ['SourceID', 'Name', 'Fields'])) {
    const xml = str(r.Fields)
    sources[num(r.SourceID)] = {
      id: num(r.SourceID),
      name: cleanText(str(r.Name)) || '(untitled source)',
      author: xmlField(xml, 'Author'),
      publisher: xmlField(xml, 'Publisher'),
      citationIds: [],
    }
  }
  for (const r of select(db, 'CitationTable', ['CitationID', 'SourceID', 'CitationName', 'Fields', 'ActualText', 'Comments'])) {
    const id = num(r.CitationID)
    const page = xmlField(str(r.Fields), 'Page') || cleanText(str(r.CitationName)) || undefined
    citations[id] = { id, sourceId: num(r.SourceID), page, urls: [] }
    const text = cleanText(str(r.ActualText))
    const comments = cleanText(str(r.Comments))
    if (text) citations[id].text = text
    if (comments) citations[id].comments = comments
    sources[num(r.SourceID)]?.citationIds.push(id)
  }
  // citation → people it supports (used to explain record images attached to citations)
  const citationPeople = new Map<number, Set<number>>()
  const cite = (cid: number, ...pids: (number | undefined)[]) => {
    for (const pid of pids) if (pid && people[pid]) citationPeople.set(cid, (citationPeople.get(cid) ?? new Set()).add(pid))
  }
  const familyPeople = (fid: number) => [families[fid]?.fatherId, families[fid]?.motherId]
  for (const r of select(db, 'CitationLinkTable', ['CitationID', 'OwnerType', 'OwnerID'])) {
    const cid = num(r.CitationID)
    if (!citations[cid]) continue
    const owner = num(r.OwnerID)
    switch (num(r.OwnerType)) {
      case 0:
        people[owner]?.citationIds.push(cid)
        cite(cid, owner)
        break
      case 1:
        families[owner]?.citationIds.push(cid)
        cite(cid, ...familyPeople(owner))
        break
      case 2: {
        const ev = events[owner] ?? disproven[owner]
        ev?.citationIds.push(cid)
        // A record cited for a shared fact names everyone in it, so its image is theirs too
        if (ev) cite(cid, ...(ev.ownerType === 'person' ? [ev.ownerId] : familyPeople(ev.ownerId)), ...(ev.shared ?? []).map((s) => s.personId))
        break
      }
      case 7: {
        const pid = nameOwner.get(owner)
        const p = pid ? people[pid] : undefined
        p?.citationIds.push(cid)
        // A private name's citation is marked, so a pack can leave it out with the name
        if (p && privateNameIds.has(owner)) (p.privateCitationIds ??= []).push(cid)
        cite(cid, pid)
        break
      }
    }
  }
  for (const r of select(db, 'URLTable', ['OwnerType', 'OwnerID', 'Name', 'URL'])) {
    const link = webLink(r)
    if (!link) continue
    const owner = num(r.OwnerID)
    const type = num(r.OwnerType)
    // 0 is a person, 3 a source, 4 a citation and 5 a place. A place detail's link is kept with its place and says
    // which detail it is for, so a pack can leave it out with a private fact. 14 is the number a detail's pictures use.
    if (type === 4) citations[owner]?.urls.push(link)
    else if (type === 3 && sources[owner]) (sources[owner].urls ??= []).push(link)
    else if (type === 0 && people[owner]) (people[owner].urls ??= []).push(link)
    else if (type === 5 || type === 14) {
      const placeId = placeOf(owner)
      const site = details.get(owner)?.name
      if (placeId) (places[placeId].urls ??= []).push(site ? { ...link, site } : link)
    }
  }

  for (const r of select(db, 'MultimediaTable', ['MediaID', 'MediaPath', 'MediaFile', 'Caption', 'Date', 'Description'])) {
    const id = num(r.MediaID)
    const file = str(r.MediaFile)
    const path = str(r.MediaPath)
    const ext = file.split('.').pop()?.toLowerCase() ?? ''
    media[id] = {
      id,
      file,
      blobKey: file ? mediaKey(path, file) : undefined,
      kind: MEDIA_MIME[ext]?.startsWith('image/') ? 'image' : 'document',
      caption: cleanText(str(r.Caption)),
      date: str(r.Date) && str(r.Date) !== '.' ? parseRMDate(str(r.Date)) : undefined,
      description: cleanText(str(r.Description)),
      personIds: [],
      links: [],
      category: 'other',
    }
  }
  const linkPerson = (m: Media, pid?: number) => {
    const p = pid ? people[pid] : undefined
    if (!p || m.personIds.includes(p.id)) return
    m.personIds.push(p.id)
    p.mediaIds.push(m.id)
  }
  const mediaLinks = select(db, 'MediaLinkTable', ['MediaID', 'OwnerType', 'OwnerID', 'IsPrimary']).sort(
    (a, b) => num(b.IsPrimary) - num(a.IsPrimary),
  )
  // Direct person links first so a person's primary photo wins over record images, and over a picture that is
  // the primary one of a name of theirs
  const order = (t: number) => (t === 0 ? 0 : t === 7 ? 1 : t === 1 ? 2 : t === 2 ? 3 : 4)
  mediaLinks.sort((a, b) => order(num(a.OwnerType)) - order(num(b.OwnerType)))
  for (const r of mediaLinks) {
    const m = media[num(r.MediaID)]
    if (!m) continue
    const owner = num(r.OwnerID)
    switch (num(r.OwnerType)) {
      case 0:
        if (!people[owner]) break
        m.links.push({ type: 'person', personId: owner })
        linkPerson(m, owner)
        break
      case 1:
        if (!families[owner]) break
        m.links.push({ type: 'family', familyId: owner })
        for (const pid of familyPeople(owner)) linkPerson(m, pid)
        break
      case 2: {
        const ev = events[owner] ?? disproven[owner]
        if (!ev) break
        // A disproven fact keeps its picture, which stays with the fact's person or couple
        m.links.push({ type: 'event', eventId: owner })
        for (const pid of ev.ownerType === 'person' ? [ev.ownerId] : familyPeople(ev.ownerId)) linkPerson(m, pid)
        break
      }
      case 3:
        if (sources[owner]) m.links.push({ type: 'source', sourceId: owner })
        break
      case 4:
        if (!citations[owner]) break
        m.links.push({ type: 'citation', citationId: owner })
        for (const pid of citationPeople.get(owner) ?? []) linkPerson(m, pid)
        break
      case 7: {
        // A picture filed under one of a person's names is a picture of them
        const pid = nameOwner.get(owner)
        if (!pid) break
        // One link to a person is enough, and a picture that is theirs some other way is not there for a private name
        const theirs = m.links.find((l) => l.type === 'person' && l.personId === pid)
        if (!theirs) m.links.push(privateNameIds.has(owner) ? { type: 'person', personId: pid, privateName: true } : { type: 'person', personId: pid })
        else if (theirs.type === 'person' && !privateNameIds.has(owner)) delete theirs.privateName
        linkPerson(m, pid)
        break
      }
      case 5:
      case 14: {
        // 14 is a place detail: the picture is filed under the place it belongs to, and says which detail it is of
        const placeId = placeOf(owner)
        const site = details.get(owner)?.name
        if (placeId) m.links.push(site ? { type: 'place', placeId, site } : { type: 'place', placeId })
        break
      }
    }
  }
  applyMediaRules({ people, events, citations, sources, media })

  let rootPersonId: number | undefined
  let rootsMagic: number | undefined
  for (const r of select(db, 'ConfigTable', ['RecType', 'DataRec'])) {
    if (num(r.RecType) !== 1) continue
    const m = /<RootPerson>(\d+)<\/RootPerson>/.exec(str(r.DataRec))
    if (m && people[Number(m[1])]) rootPersonId = Number(m[1])
    // "12000" is RootsMagic 12
    const version = Number(/<Version>(\d+)<\/Version>/.exec(str(r.DataRec))?.[1])
    if (version >= 8000) rootsMagic = Math.floor(version / 1000)
  }
  if (!rootPersonId) {
    const ids = Object.keys(people).map(Number)
    rootPersonId = ids.length ? minOf(ids) : undefined
  }

  return {
    version: 1,
    importedAt: new Date().toISOString(),
    sourceName,
    dateRules: DATE_RULES,
    importRules: IMPORT_RULES,
    rootsMagic,
    rootPersonId,
    people,
    families,
    events,
    disproven,
    places,
    sources,
    citations,
    media,
  }
}

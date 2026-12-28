import type { Database } from 'sql.js'
import type { Citation, Family, Media, ParentTie, Person, Place, Source, TreeData, TreeEvent } from './model'
import { DATE_RULES, parseRMDate } from './rmdate'
import { inferCountry, placeKey, splitPlace } from './places'
import { cleanText } from './text'
import { minOf } from './stats'
import { applyMediaRules } from './mediakind'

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

function hasTable(db: Database, name: string) {
  return rows(db, `SELECT name FROM sqlite_master WHERE type='table' AND name='${name}'`).length > 0
}

const str = (v: unknown) => (v == null ? '' : v instanceof Uint8Array ? new TextDecoder().decode(v) : String(v))
const num = (v: unknown) => (v == null ? 0 : Number(v))

function xmlField(xml: string, field: string): string | undefined {
  const re = new RegExp(`<Name>${field}</Name>\\s*<Value>([^]*?)</Value>`, 'i')
  const m = re.exec(xml)
  return m ? cleanText(m[1]) : undefined
}

// ChildTable.RelFather and RelMother. 0 is birth and 7 is unknown, which is read as birth.
const PARENT_TIES: Record<number, ParentTie> = { 1: 'adopted', 2: 'step', 3: 'foster', 4: 'related', 5: 'guardian', 6: 'sealed' }

/** The key RootsMagic uses for media inside a .rmbackup: upper-case md5 of "<MediaPath>\<MediaFile>". */
export type MediaKeyFn = (path: string, file: string) => string

export function importRootsMagic(db: Database, sourceName: string, mediaKey: MediaKeyFn): TreeData {
  const people: Record<number, Person> = {}
  const families: Record<number, Family> = {}
  const events: Record<number, TreeEvent> = {}
  const places: Record<number, Place> = {}
  const sources: Record<number, Source> = {}
  const citations: Record<number, Citation> = {}
  const media: Record<number, Media> = {}

  for (const r of rows(db, 'SELECT PersonID, Sex, Living, Note FROM PersonTable')) {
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
  for (const r of rows(db, 'SELECT NameID, OwnerID, Surname, Given, Prefix, Suffix, Nickname, IsPrimary FROM NameTable')) {
    const p = people[num(r.OwnerID)]
    if (!p) continue
    nameOwner.set(num(r.NameID), p.id)
    const given = cleanText(str(r.Given))
    const surname = cleanText(str(r.Surname))
    const full = [cleanText(str(r.Prefix)), given, surname, cleanText(str(r.Suffix))].filter(Boolean).join(' ')
    if (num(r.IsPrimary) === 1) {
      p.given = given
      p.surname = surname
      p.prefix = cleanText(str(r.Prefix))
      p.suffix = cleanText(str(r.Suffix))
      p.nickname = cleanText(str(r.Nickname))
      p.fullName = full || '(unnamed)'
    } else if (full) {
      p.altNames.push(full)
    }
  }

  for (const r of rows(db, 'SELECT FamilyID, FatherID, MotherID FROM FamilyTable')) {
    const id = num(r.FamilyID)
    const fatherId = num(r.FatherID) || undefined
    const motherId = num(r.MotherID) || undefined
    families[id] = { id, fatherId, motherId, childIds: [], eventIds: [], citationIds: [] }
    for (const pid of [fatherId, motherId]) if (pid && people[pid]) people[pid].spouseFamilyIds.push(id)
  }

  const childRows = rows(db, 'SELECT ChildID, FamilyID, ChildOrder, RelFather, RelMother FROM ChildTable').sort(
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
  for (const r of rows(db, 'SELECT PlaceID, PlaceType, Name, MasterID FROM PlaceTable')) {
    const id = num(r.PlaceID)
    const name = cleanText(str(r.Name)).replace(/,\s*$/, '')
    const type = num(r.PlaceType)
    if (type === 0) places[id] = { id, name, parts: splitPlace(name), country: inferCountry(name), key: placeKey(name) }
    else if (type === 2) details.set(id, { name, masterId: num(r.MasterID) })
    else if (type === 1) temples.set(id, name.replace(/^[A-Z0-9]+ - /, ''))
  }
  /** The place an id stands for: itself, or the place a detail belongs to */
  const placeOf = (id: number) => {
    if (places[id]) return id
    const master = details.get(id)?.masterId
    return master && places[master] ? master : undefined
  }

  const factNames = new Map<number, string>()
  for (const r of rows(db, 'SELECT FactTypeID, Name FROM FactTypeTable')) factNames.set(num(r.FactTypeID), str(r.Name))

  for (const r of rows(
    db,
    'SELECT EventID, EventType, OwnerType, OwnerID, PlaceID, SiteID, Date, IsPrimary, Details, Note FROM EventTable',
  )) {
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
    events[id] = ev
    if (ownerType === 'family') {
      families[ownerId]?.eventIds.push(id)
      continue
    }
    const p = people[ownerId]
    if (!p) continue
    p.eventIds.push(id)
    const primary = num(r.IsPrimary) === 1
    const slot = ev.type === 'Birth' ? 'birthEventId' : ev.type === 'Death' ? 'deathEventId' : ev.type === 'Burial' ? 'burialEventId' : undefined
    if (slot && (p[slot] === undefined || primary)) p[slot] = id
  }

  for (const r of rows(db, 'SELECT SourceID, Name, Fields FROM SourceTable')) {
    const xml = str(r.Fields)
    sources[num(r.SourceID)] = {
      id: num(r.SourceID),
      name: cleanText(str(r.Name)) || '(untitled source)',
      author: xmlField(xml, 'Author'),
      publisher: xmlField(xml, 'Publisher'),
      citationIds: [],
    }
  }
  for (const r of rows(db, 'SELECT CitationID, SourceID, CitationName, Fields FROM CitationTable')) {
    const id = num(r.CitationID)
    const page = xmlField(str(r.Fields), 'Page') || cleanText(str(r.CitationName)) || undefined
    citations[id] = { id, sourceId: num(r.SourceID), page, urls: [] }
    sources[num(r.SourceID)]?.citationIds.push(id)
  }
  // citation → people it supports (used to explain record images attached to citations)
  const citationPeople = new Map<number, Set<number>>()
  const cite = (cid: number, ...pids: (number | undefined)[]) => {
    for (const pid of pids) if (pid && people[pid]) citationPeople.set(cid, (citationPeople.get(cid) ?? new Set()).add(pid))
  }
  const familyPeople = (fid: number) => [families[fid]?.fatherId, families[fid]?.motherId]
  for (const r of rows(db, 'SELECT CitationID, OwnerType, OwnerID FROM CitationLinkTable')) {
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
        const ev = events[owner]
        ev?.citationIds.push(cid)
        if (ev) cite(cid, ...(ev.ownerType === 'person' ? [ev.ownerId] : familyPeople(ev.ownerId)))
        break
      }
      case 7: {
        const pid = nameOwner.get(owner)
        if (pid) people[pid]?.citationIds.push(cid)
        cite(cid, pid)
        break
      }
    }
  }
  if (hasTable(db, 'URLTable')) {
    for (const r of rows(db, 'SELECT OwnerType, OwnerID, Name, URL FROM URLTable')) {
      if (num(r.OwnerType) !== 4) continue
      const url = str(r.URL)
      if (/^https?:\/\//i.test(url)) citations[num(r.OwnerID)]?.urls.push({ name: cleanText(str(r.Name)), url })
    }
  }

  for (const r of rows(db, 'SELECT MediaID, MediaPath, MediaFile, Caption, Date, Description FROM MultimediaTable')) {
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
  const mediaLinks = rows(db, 'SELECT MediaID, OwnerType, OwnerID, IsPrimary FROM MediaLinkTable').sort(
    (a, b) => num(b.IsPrimary) - num(a.IsPrimary),
  )
  // Direct person links first so a person's primary photo wins over record images
  const order = (t: number) => (t === 0 ? 0 : t === 1 ? 1 : t === 2 ? 2 : 3)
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
        const ev = events[owner]
        if (!ev) break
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
      case 5:
      case 14: {
        // 14 is a place detail: the picture is filed under the place it belongs to
        const placeId = placeOf(owner)
        if (placeId) m.links.push({ type: 'place', placeId })
        break
      }
    }
  }
  applyMediaRules({ people, events, citations, sources, media })

  let rootPersonId: number | undefined
  if (hasTable(db, 'ConfigTable')) {
    for (const r of rows(db, 'SELECT RecType, DataRec FROM ConfigTable')) {
      if (num(r.RecType) !== 1) continue
      const m = /<RootPerson>(\d+)<\/RootPerson>/.exec(str(r.DataRec))
      if (m && people[Number(m[1])]) rootPersonId = Number(m[1])
    }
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
    rootPersonId,
    people,
    families,
    events,
    places,
    sources,
    citations,
    media,
  }
}

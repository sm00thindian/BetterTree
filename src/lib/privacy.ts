import type { MediaLink, TreeData } from './model'
import { allFacts, blankPerson, coupleOf, factOf, factOwnerIds, factPeopleIds, VITAL_SLOT } from './tree'

// What the tree's owner marked private in RootsMagic: a fact or an alternate name by its Private box, and the
// part of a note written inside {braces}. A GEDCOM file can mark a fact, or a whole person or family. The owner sees all of it. A pack leaves it out unless they say otherwise.

// A brace that is never closed makes the rest of the note private, which is how a whole note is marked
const PRIVATE_TEXT = /\s*\{[^{}]*(\}|$)/g
const hasPrivateText = (s: string) => s.includes('{')

/**
 * Whether the private and proof marks of this tree were read at all. A tree stored before the importer stamped
 * its trees has none, so nothing in it can be left out until its backup is added again.
 */
export const knowsPrivate = (t: TreeData) => t.importRules !== undefined

/** A note without its private asides */
export function publicText(note: string) {
  // Innermost braces first, and again until none is left, so an aside inside an aside does not leave its outer half
  let text = note
  while (text.includes('{')) text = text.replace(PRIVATE_TEXT, '')
  return text.trim()
}

/**
 * Every piece of free text the owner may have written a private aside in, replaced by what `rewrite` gives back.
 * The one list of such fields, so a new one is counted and cleaned alike. A private fact goes whole, so its note
 * is not one of them.
 */
function eachNote(t: TreeData, rewrite: (text: string) => string | undefined) {
  for (const p of Object.values(t.people)) p.note = rewrite(p.note) ?? p.note
  for (const e of allFacts(t)) if (!e.private) e.note = rewrite(e.note) ?? e.note
  for (const m of Object.values(t.media)) m.description = rewrite(m.description) ?? m.description
  for (const c of Object.values(t.citations)) {
    if (c.text !== undefined) c.text = rewrite(c.text) ?? c.text
    if (c.comments !== undefined) c.comments = rewrite(c.comments) ?? c.comments
  }
}

/** How much of a tree is marked private, for telling the owner what a pack would leave out */
export function privateCounts(t: TreeData): { people: number; facts: number; names: number; notes: number } {
  let notes = 0
  eachNote(t, (text) => {
    if (hasPrivateText(text)) notes++
    return undefined
  })
  return {
    people: Object.values(t.people).filter((p) => p.private).length,
    facts: allFacts(t).filter((e) => e.private).length,
    names: Object.values(t.people).reduce((n, p) => n + (p.privateNames?.length ?? 0), 0),
    notes,
  }
}

export const hasPrivate = (t: TreeData) => Object.values(privateCounts(t)).some(Boolean)

/** What a tree's people, families and facts point at: every citation with the people it is cited for, and every place */
function references(t: TreeData) {
  const cited = new Map<number, Set<number>>()
  const cite = (x: { citationIds: number[] }, people: number[]) => {
    for (const c of x.citationIds) {
      const forPeople = cited.get(c) ?? new Set()
      for (const id of people) forPeople.add(id)
      cited.set(c, forPeople)
    }
  }
  const places = new Set<number>()
  const sites = new Set<string>()
  for (const p of Object.values(t.people)) cite(p, [p.id])
  for (const f of Object.values(t.families)) cite(f, coupleOf(t, f.id))
  for (const e of allFacts(t)) {
    cite(e, factPeopleIds(t, e))
    if (e.placeId === undefined) continue
    places.add(e.placeId)
    if (e.site) sites.add(siteKey(e.placeId, e.site))
  }
  return { cited, places, sites }
}
/** A place detail (a cemetery, church or address) as facts and web links name it: by its place and its own name */
const siteKey = (placeId: number, site: string) => `${placeId}|${site}`
type Cited = ReturnType<typeof references>['cited']

/** Everyone a picture's links tie it to, the way the importer works it out */
function peopleOf(t: TreeData, links: MediaLink[], cited: Cited): Set<number> {
  const out = new Set<number>()
  const add = (ids: Iterable<number>) => {
    for (const id of ids) if (t.people[id]) out.add(id)
  }
  for (const l of links) {
    if (l.type === 'person') add([l.personId])
    else if (l.type === 'family') add(coupleOf(t, l.familyId))
    else if (l.type === 'citation') add(cited.get(l.citationId) ?? [])
    else if (l.type === 'event') {
      const e = factOf(t, l.eventId)
      if (e) add(factOwnerIds(t, e))
    }
  }
  return out
}

/** Takes out the facts and names marked private, and the private asides in every note */
function removeMarked(t: TreeData) {
  const gone = new Set<number>()
  for (const pool of [t.events, t.disproven ?? {}])
    for (const e of Object.values(pool)) {
      if (!e.private) continue
      gone.add(e.id)
      delete pool[e.id]
    }
  eachNote(t, publicText)
  for (const p of Object.values(t.people)) {
    // A private name's citation is one entry in the person's list, which may hold the same citation again for something public
    for (const c of p.privateCitationIds ?? []) {
      const at = p.citationIds.indexOf(c)
      if (at >= 0) p.citationIds.splice(at, 1)
    }
    delete p.privateCitationIds
    delete p.privateNames
    p.eventIds = p.eventIds.filter((id) => !gone.has(id))
    if (p.sharedEventIds) p.sharedEventIds = p.sharedEventIds.filter((id) => !gone.has(id))
    // A private birth, death or burial gives way to another fact of that type, if the person has one
    for (const [type, slot] of Object.entries(VITAL_SLOT)) if (p[slot] !== undefined && gone.has(p[slot])) p[slot] = p.eventIds.find((id) => t.events[id].type === type)
  }
  for (const f of Object.values(t.families)) {
    f.eventIds = f.eventIds.filter((id) => !gone.has(id))
    if (f.private) f.citationIds = []
  }
  // Someone private as a whole keeps their place, so the tree still holds together, and nothing that says who they are
  for (const p of Object.values(t.people)) {
    if (!p.private) continue
    const { id, sex, living, parentFamilyIds, spouseFamilyIds, mediaIds, eventIds, sharedEventIds } = p
    t.people[id] = { ...blankPerson(id, sex), fullName: '(private)', private: true, living, parentFamilyIds, spouseFamilyIds, mediaIds, eventIds, sharedEventIds }
  }
}

/** A citation nothing public cites any more would name what it was for, and so would a source left with no citations */
function dropCitations(t: TreeData, lost: number[]) {
  const sources = new Set<number>()
  for (const id of lost) {
    if (!t.citations[id]) continue
    sources.add(t.citations[id].sourceId)
    delete t.citations[id]
  }
  for (const id of sources) {
    const source = t.sources[id]
    if (!source) continue
    source.citationIds = source.citationIds.filter((c) => t.citations[c])
    if (!source.citationIds.length) delete t.sources[id]
  }
}

/** A picture stays only with the people its remaining links tie it to, and goes when the last of its links does */
function dropPictures(t: TreeData, shownWith: Map<number, Set<number>>, cited: Cited, lostSites: Set<string>) {
  const stands = (l: MediaLink) => {
    switch (l.type) {
      case 'place':
        // The picture of a cemetery or address goes when only a private fact was there
        return !l.site || !lostSites.has(siteKey(l.placeId, l.site))
      case 'person':
        // Filed under a private name, the picture is there for the name
        return !l.privateName && !t.people[l.personId]?.private
      case 'family':
        return !t.families[l.familyId]?.private
      case 'event':
        return !!factOf(t, l.eventId)
      case 'citation':
        return !!t.citations[l.citationId]
      case 'source':
        return !!t.sources[l.sourceId]
      default:
        return true
    }
  }
  for (const m of Object.values(t.media)) {
    const links = m.links.filter(stands)
    const gone = links.length < m.links.length && !links.length
    const people = peopleOf(t, links, cited)
    // Everyone goes with a picture that goes; otherwise only those whom nothing ties to it now
    for (const pid of gone ? m.personIds : (shownWith.get(m.id) ?? [])) {
      if (!gone && people.has(pid)) continue
      m.personIds = m.personIds.filter((id) => id !== pid)
      const p = t.people[pid]
      if (p) p.mediaIds = p.mediaIds.filter((id) => id !== m.id)
    }
    if (gone) delete t.media[m.id]
    else m.links = links
  }
}

/** A place only a private fact was at would still be listed and found by its name, unless a picture is filed under it */
function dropPlaces(t: TreeData, lost: number[]) {
  if (!lost.length) return
  const filed = new Set(Object.values(t.media).flatMap((m) => m.links.flatMap((l) => (l.type === 'place' ? [l.placeId] : []))))
  for (const id of lost) if (!filed.has(id)) delete t.places[id]
}

/** A web link kept with a place detail names it, so it goes when only a private fact was at that cemetery or address */
function dropSiteLinks(t: TreeData, lost: Set<string>) {
  if (!lost.size) return
  for (const place of Object.values(t.places)) {
    if (!place.urls) continue
    place.urls = place.urls.filter((u) => !u.site || !lost.has(siteKey(place.id, u.site)))
    if (!place.urls.length) delete place.urls
  }
}

/**
 * A copy of the tree without what is marked private: the facts, the alternate names, the {braced} parts of
 * notes, and who a person marked as a whole is, and with them any citation, source, picture or place that was there only for a private fact or name.
 * What goes with them is whatever the tree pointed at before and no longer does, so nothing has to be kept track
 * of as the marked items are removed.
 */
export function withoutPrivate(tree: TreeData): TreeData {
  const t = structuredClone(tree)
  const before = references(t)
  const shownWith = new Map(Object.values(t.media).map((m) => [m.id, peopleOf(t, m.links, before.cited)]))
  removeMarked(t)
  const after = references(t)
  const lostSites = new Set([...before.sites].filter((s) => !after.sites.has(s)))
  dropCitations(t, [...before.cited.keys()].filter((c) => !after.cited.has(c)))
  dropPictures(t, shownWith, after.cited, lostSites)
  dropPlaces(t, [...before.places].filter((id) => !after.places.has(id)))
  dropSiteLinks(t, lostSites)
  return t
}

import type { Family, GDate, Person, TreeData, TreeEvent } from '../model'
import { parseRMDate } from '../rmdate'

// Tiny synthetic tree builder for tests. All names are fictional.

export function yearDate(y: number, m = 0, d = 0): GDate {
  return parseRMDate(`D.+${String(y).padStart(4, '0')}${String(m).padStart(2, '0')}${String(d).padStart(2, '0')}..+00000000..`)
}

export class TreeBuilder {
  t: TreeData = {
    version: 1,
    importedAt: '',
    sourceName: 'test',
    people: {},
    families: {},
    events: {},
    places: {},
    sources: {},
    citations: {},
    media: {},
  }
  private nextEvent = 1
  private nextFamily = 1

  person(id: number, given: string, surname: string, sex: Person['sex'], birth?: GDate, death?: GDate): this {
    this.t.people[id] = {
      id, sex, given, surname, prefix: '', suffix: '', nickname: '', fullName: `${given} ${surname}`,
      altNames: [], living: false, note: '', parentFamilyIds: [], spouseFamilyIds: [], eventIds: [], mediaIds: [], citationIds: [],
    }
    if (birth) this.t.people[id].birthEventId = this.event(id, 'Birth', birth)
    if (death) this.t.people[id].deathEventId = this.event(id, 'Death', death)
    return this
  }

  event(ownerId: number, type: string, date: GDate, ownerType: TreeEvent['ownerType'] = 'person'): number {
    const id = this.nextEvent++
    this.t.events[id] = { id, type, ownerType, ownerId, date, details: '', note: '', citationIds: [] }
    if (ownerType === 'person') this.t.people[ownerId].eventIds.push(id)
    else this.t.families[ownerId].eventIds.push(id)
    return id
  }

  family(fatherId: number | undefined, motherId: number | undefined, childIds: number[]): number {
    const id = this.nextFamily++
    const f: Family = { id, fatherId, motherId, childIds, eventIds: [], citationIds: [] }
    this.t.families[id] = f
    for (const p of [fatherId, motherId]) if (p) this.t.people[p].spouseFamilyIds.push(id)
    for (const c of childIds) this.t.people[c].parentFamilyIds.push(id)
    return id
  }

  /** Share a fact with someone else in the tree, as RootsMagic's shared facts do */
  share(eventId: number, personId: number, role: string): this {
    ;(this.t.events[eventId].shared ??= []).push({ personId, role })
    ;(this.t.people[personId].sharedEventIds ??= []).push(eventId)
    return this
  }
}

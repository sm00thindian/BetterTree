import { describe, expect, it } from 'vitest'
import { TreeBuilder, yearDate } from './fixtures'
import { knowsPrivate, hasPrivate, privateCounts, publicText, withoutPrivate } from '../privacy'
import type { TreeData } from '../model'

// 1 Ada + 2 Ben. Ada has a public birth (1), a private birth (2) that was her primary one, a private divorce (3)
// and a public residence (4) whose note has a private aside. Citation 1 (source 1) supports only the divorce;
// citation 2 (source 2) supports the divorce and the residence. Picture 1 is on the divorce alone, picture 2 on
// the divorce and on Ben, picture 3 on citation 1, and picture 4 on Ada herself.
function tree(): TreeData {
  const b = new TreeBuilder()
  b.person(1, 'Ada', 'Finch', 'F', yearDate(1880)).person(2, 'Ben', 'Finch', 'M')
  b.family(2, 1, [])
  const t = b.t
  const hidden = b.event(1, 'Birth', yearDate(1879))
  const divorce = b.event(1, 'Divorce', yearDate(1910))
  const home = b.event(1, 'Residence', yearDate(1911))
  t.events[hidden].private = true
  t.events[divorce].private = true
  t.people[1].birthEventId = hidden
  t.events[home].note = 'Kept a shop. {Owed rent.} Moved in spring.'
  t.people[1].note = '{Family story only.}'
  t.people[1].privateNames = ['Ada Crow']
  t.sources[1] = { id: 1, name: 'Divorce decree', citationIds: [1], urls: [{ name: 'The decree', url: 'https://example.org/decree' }] }
  t.sources[2] = { id: 2, name: 'City directory', citationIds: [2], urls: [{ name: '', url: 'https://example.org/directory' }] }
  t.citations[1] = { id: 1, sourceId: 1, urls: [] }
  t.citations[2] = { id: 2, sourceId: 2, urls: [] }
  t.events[divorce].citationIds = [1, 2]
  t.events[home].citationIds = [2]
  const media = (id: number, personIds: number[], links: TreeData['media'][number]['links']) => {
    t.media[id] = { id, file: `${id}.jpg`, kind: 'image', caption: '', description: '', personIds, links, category: 'other' }
    for (const p of personIds) t.people[p].mediaIds.push(id)
  }
  media(1, [1], [{ type: 'event', eventId: divorce }])
  media(2, [1, 2], [{ type: 'event', eventId: divorce }, { type: 'person', personId: 2 }])
  media(3, [1], [{ type: 'citation', citationId: 1 }])
  media(4, [1], [{ type: 'person', personId: 1 }])
  return t
}

describe('private items', () => {
  it('takes the braced part out of a note', () => {
    expect(publicText('Kept a shop. {Owed rent.} Moved in spring.')).toBe('Kept a shop. Moved in spring.')
    expect(publicText('{All of it.}')).toBe('')
    expect(publicText('Nothing private here')).toBe('Nothing private here')
    // A brace that is never closed hides the rest of the note, and an aside inside an aside goes whole
    expect(publicText('Kept a shop. {Owed rent, never paid')).toBe('Kept a shop.')
    expect(publicText('{The whole note')).toBe('')
    expect(publicText('Open. {Outer {inner} still outer.} Done.')).toBe('Open. Done.')
  })
  it('knows a tree stored before the marks were read has none to go by', () => {
    expect(knowsPrivate(new TreeBuilder().t)).toBe(false)
    expect(knowsPrivate({ ...new TreeBuilder().t, importRules: 2 })).toBe(true)
  })
  it('reads a braced aside in a picture’s description as private too', () => {
    const t = tree()
    const notes = privateCounts(t).notes
    t.media[4].description = 'On the porch. {Taken the week she left.}'
    expect(privateCounts(t).notes).toBe(notes + 1)
    expect(withoutPrivate(t).media[4].description).toBe('On the porch.')
  })
  it('counts what a pack would leave out', () => {
    expect(privateCounts(tree())).toEqual({ people: 0, facts: 2, names: 1, notes: 2 })
    expect(privateCounts(new TreeBuilder().t)).toEqual({ people: 0, facts: 0, names: 0, notes: 0 })
  })
  it('leaves out private facts, names and note text, and does not touch the tree it was given', () => {
    const t = tree()
    const before = JSON.stringify(t)
    const pub = withoutPrivate(t)
    expect(JSON.stringify(t)).toBe(before)
    expect(Object.values(pub.events).map((e) => e.type)).toEqual(['Birth', 'Residence'])
    expect(pub.people[1].eventIds).toEqual([1, 4])
    // The private birth was the one in use; the public one takes its place
    expect(pub.people[1].birthEventId).toBe(1)
    expect(pub.people[1].privateNames).toBeUndefined()
    expect(pub.people[1].note).toBe('')
    expect(pub.events[4].note).toBe('Kept a shop. Moved in spring.')
    expect(hasPrivate(t)).toBe(true)
    expect(hasPrivate(pub)).toBe(false)
  })
  it('drops a citation, source or picture that was there only for a private fact', () => {
    const pub = withoutPrivate(tree())
    // Citation 2 still supports the residence; citation 1 and its source supported only the divorce
    expect(Object.keys(pub.citations)).toEqual(['2'])
    expect(Object.keys(pub.sources)).toEqual(['2'])
    // A source's own web link goes with the source and stays with one still cited
    expect(JSON.stringify(pub)).not.toContain('example.org/decree')
    expect(pub.sources[2].urls).toEqual([{ name: '', url: 'https://example.org/directory' }])
    // Pictures 1 and 3 were there only for the divorce; picture 2 stays with Ben, and no longer with Ada
    expect(Object.keys(pub.media)).toEqual(['2', '4'])
    expect(pub.media[2]).toMatchObject({ personIds: [2], links: [{ type: 'person', personId: 2 }] })
    expect(pub.people[1].mediaIds).toEqual([4])
    expect(pub.people[2].mediaIds).toEqual([2])
  })
  it('leaves nothing behind that points at a private fact or name', () => {
    const t = tree()
    const place = (id: number, name: string) => (t.places[id] = { id, name, parts: name.split(', '), key: name.toLowerCase() })
    // The divorce was at a place nothing else is at; the residence is at another
    place(1, 'Reno, Nevada')
    place(2, 'Dayton, Ohio')
    t.events[3].placeId = 1
    t.events[4].placeId = 2
    // Citation 3 supports the divorce and a fact of Ben's, and picture 5 is of that citation
    t.events[5] = { id: 5, type: 'Residence', ownerType: 'person', ownerId: 2, date: yearDate(1912), details: '', note: '', citationIds: [3] }
    t.people[2].eventIds.push(5)
    t.sources[3] = { id: 3, name: 'Court calendar', citationIds: [3, 4] }
    t.citations[3] = { id: 3, sourceId: 3, urls: [] }
    t.events[3].citationIds.push(3)
    t.media[5] = { id: 5, file: '5.jpg', kind: 'image', caption: '', description: '', personIds: [1, 2], links: [{ type: 'citation', citationId: 3 }], category: 'record' }
    t.people[1].mediaIds.push(5)
    t.people[2].mediaIds.push(5)
    // Citation 4 is for Ada's private name alone; citation 2 is for Ben's private name and for Ben himself
    t.citations[4] = { id: 4, sourceId: 3, urls: [] }
    t.people[1].citationIds = [4]
    t.people[1].privateCitationIds = [4]
    t.people[2].citationIds = [2, 2]
    t.people[2].privateCitationIds = [2]
    // Picture 6 was on a fact that is private and disproven
    t.disproven = { 9: { id: 9, type: 'Divorce', ownerType: 'person', ownerId: 1, date: yearDate(1909), details: '', note: '', citationIds: [], proof: 'disproven', private: true } }
    t.media[6] = { id: 6, file: '6.jpg', kind: 'image', caption: '', description: '', personIds: [1], links: [{ type: 'event', eventId: 9 }], category: 'portrait' }
    t.people[1].mediaIds.push(6)

    const pub = withoutPrivate(t)
    expect(Object.keys(pub.places)).toEqual(['2'])
    // The picture of a citation the divorce shared with Ben's fact is Ben's alone now
    expect(pub.media[5]).toMatchObject({ personIds: [2], links: [{ type: 'citation', citationId: 3 }] })
    expect(pub.media[6]).toBeUndefined()
    expect(pub.people[1].mediaIds).toEqual([4])
    expect(pub.people[2].mediaIds).toEqual([2, 5])
    expect(pub.people[1]).toMatchObject({ citationIds: [] })
    expect(pub.people[1].privateCitationIds).toBeUndefined()
    expect(pub.people[2].citationIds).toEqual([2])
    expect(Object.keys(pub.citations)).toEqual(['2', '3'])
    expect(pub.sources[3].citationIds).toEqual([3])
  })
  it('leaves out a private fact that is also disproven', () => {
    const t = tree()
    t.disproven = { 9: { id: 9, type: 'Birth', ownerType: 'person', ownerId: 1, date: yearDate(1870), details: '', note: '', citationIds: [], proof: 'disproven', private: true } }
    expect(privateCounts(t).facts).toBe(3)
    expect(withoutPrivate(t).disproven).toEqual({})
  })
})

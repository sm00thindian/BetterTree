import { describe, expect, it } from 'vitest'
import { TreeBuilder, yearDate } from './fixtures'
import type { Media, MediaLink } from '../model'
import { applyMediaRules, captionIsGravestone, captionIsRecord, choiceOf, isPortrait, mediaGroup, mediaLabel, recordKindIn, withChoice, withChoices } from '../mediakind'

// Fictional families only.

/** Opal (1) lived in the age of photography; Jude (2) and Cecile (3) died long before it. */
function family() {
  const b = new TreeBuilder()
  b.person(1, 'Opal', 'Finch', 'F', yearDate(1890), yearDate(1960))
  b.person(2, 'Jude', 'Finch', 'M', yearDate(1720), yearDate(1790))
  b.person(3, 'Cecile', 'Marchand', 'F', yearDate(1725))
  return b
}

let nextId = 1
function picture(b: TreeBuilder, caption: string, links: MediaLink[], extra: Partial<Media> = {}): Media {
  const id = nextId++
  const personIds = links.flatMap((l) => (l.type === 'person' ? [l.personId] : l.type === 'event' ? [b.t.events[l.eventId].ownerId] : []))
  const m: Media = { id, file: `${id}.jpg`, blobKey: `K${id}`, kind: 'image', caption, description: '', personIds, links, category: 'other', ...extra }
  b.t.media[id] = m
  return m
}
const of = (personId: number): MediaLink[] => [{ type: 'person', personId }]

function cited(b: TreeBuilder, sourceName: string, backs: string[] = []): MediaLink[] {
  const sid = Object.keys(b.t.sources).length + 1
  const cid = Object.keys(b.t.citations).length + 1
  b.t.sources[sid] = { id: sid, name: sourceName, citationIds: [cid] }
  b.t.citations[cid] = { id: cid, sourceId: sid, urls: [] }
  for (const type of backs) b.t.events[b.event(1, type, yearDate(1900))].citationIds.push(cid)
  return [{ type: 'citation', citationId: cid }]
}

describe('reading what a caption says', () => {
  it('names the kind of record, in English and French', () => {
    expect(recordKindIn('1750 Saint-Aubin baptism - Jude Finch')).toBe('Baptism')
    expect(recordKindIn('Acte de baptême, 1750')).toBe('Baptism')
    expect(recordKindIn('Death certificate')).toBe('Death')
    expect(recordKindIn('Acte de décès')).toBe('Death')
    expect(recordKindIn('1900 United States Federal Census')).toBe('Census')
    expect(recordKindIn('Recensement de 1851')).toBe('Census')
    expect(recordKindIn('Passenger and Crew Lists, 1820-1957')).toBe('Immigration')
    expect(recordKindIn('WWII Draft Cards Young Men')).toBe('Military')
    expect(recordKindIn('Wills and Probate Records')).toBe('Will or probate')
    expect(recordKindIn('Treaty with the Wenonah, 1826')).toBe('Treaty or roll')
    expect(recordKindIn('Opal at the lake')).toBeUndefined()
  })

  it('takes the first kind a title names', () => {
    expect(recordKindIn('Baptisms, Marriages, and Burials, 1760-1923')).toBe('Baptism')
    expect(recordKindIn('Indian Censuses and Rolls')).toBe('Census')
  })

  it('is not fooled by names that look like record words', () => {
    expect(recordKindIn('Jean-Baptiste Marchand')).toBeUndefined()
    expect(captionIsRecord('Will Page and Christen Graves')).toBe(false)
    expect(captionIsGravestone('Mary Graves, 1910')).toBe(false)
    expect(captionIsRecord('The Finch family')).toBe(false)
  })

  it('treats a named photograph as a photograph', () => {
    expect(captionIsRecord('Marriage of Opal and Tobias')).toBe(true)
    expect(captionIsRecord('Wedding of Opal and Tobias')).toBe(false)
    expect(captionIsRecord('Marriage photo')).toBe(false)
    expect(captionIsRecord('Passport photo')).toBe(false)
    expect(captionIsRecord('Parish register, page 12')).toBe(true)
  })

  it('knows a gravestone', () => {
    expect(captionIsGravestone('Finch headstone')).toBe(true)
    expect(captionIsGravestone('Find a Grave')).toBe(true)
    expect(captionIsGravestone('Pierre tombale')).toBe(true)
  })
})

describe('working out what each picture is', () => {
  it('files a picture attached to a person by its caption', () => {
    const b = family()
    const photo = picture(b, 'Opal, 1920', of(1))
    const census = picture(b, '1900 census, Finch household', of(1))
    const marriage = picture(b, 'Marriage - Opal Finch', of(1))
    const register = picture(b, 'Parish register', of(1))
    const stone = picture(b, 'Opal Finch headstone', of(1))
    const wedding = picture(b, 'Wedding photo', of(1))
    applyMediaRules(b.t)
    expect(mediaLabel(photo)).toBe('Photo')
    expect(mediaLabel(census)).toBe('Census')
    expect(mediaLabel(marriage)).toBe('Marriage record')
    expect(mediaLabel(register)).toBe('Record')
    expect(mediaLabel(stone)).toBe('Gravestone')
    expect(mediaLabel(wedding)).toBe('Photo')
    // Only a photo of the person may be their picture
    expect([photo, census, marriage, register, stone, wedding].map(isPortrait)).toEqual([true, false, false, false, false, true])
    // A gravestone still sits with the photos
    expect(stone.category).toBe('portrait')
  })

  it('uses the file name when there is no caption', () => {
    const b = family()
    const m = picture(b, '', of(1), { file: '1900_census-finch.jpg' })
    applyMediaRules(b.t)
    expect(mediaLabel(m)).toBe('Census')
  })

  it('never calls something from before photography a photo', () => {
    const b = family()
    const dated = picture(b, 'Opal’s family', of(1), { date: yearDate(1750) })
    const early = picture(b, 'Jude', of(2))
    const earlyNoDeath = picture(b, 'Cecile', of(3))
    const mixed = picture(b, 'Jude and Opal', [...of(1), ...of(2)])
    const painted = picture(b, 'Portrait of Jude', of(2))
    const baptism = picture(b, 'Jude', [{ type: 'event', eventId: b.event(2, 'Baptism', yearDate(1720)) }])
    applyMediaRules(b.t)
    expect(dated.category).toBe('record')
    expect(early.category).toBe('record')
    expect(earlyNoDeath.category).toBe('record')
    // Someone in it lived to be photographed, and a caption that says portrait is believed
    expect(mixed.category).toBe('portrait')
    expect(painted.category).toBe('portrait')
    // Attached to a baptism, so that is what it records
    expect(mediaLabel(baptism)).toBe('Baptism record')
  })

  it('names what a cited record image records', () => {
    const b = family()
    const byCaption = picture(b, 'Burial of Jude', cited(b, 'Parish papers'))
    const bySource = picture(b, '31121_0042', cited(b, '1910 United States Federal Census', ['Birth', 'Residence']))
    const byFact = picture(b, '4428_11', cited(b, 'Vital and Church Records, 1621-1968', ['Christen']))
    const unknown = picture(b, '4428_12', cited(b, 'Vital and Church Records, 1621-1968', ['Birth', 'Death']))
    applyMediaRules(b.t)
    expect([byCaption, bySource, byFact, unknown].map(mediaLabel)).toEqual(['Burial record', 'Census', 'Baptism record', 'Record'])
    expect([byCaption, bySource, byFact, unknown].every((m) => m.category === 'record')).toBe(true)
  })

  it('leaves documents and unattached files as they are', () => {
    const b = family()
    const doc = picture(b, 'Census notes', of(1), { kind: 'document', file: 'notes.html' })
    const loose = picture(b, 'Census', [])
    applyMediaRules(b.t)
    expect(doc.category).toBe('document')
    expect(loose.category).toBe('other')
    expect(choiceOf(doc)).toBeUndefined()
    expect(choiceOf(loose)).toBeUndefined()
  })

  it('gives the same answer when run again, and drops what no longer applies', () => {
    const b = family()
    const m = picture(b, '1900 census', of(1))
    applyMediaRules(b.t)
    applyMediaRules(b.t)
    expect(m).toMatchObject({ category: 'record', recordOf: 'Census' })
    m.caption = 'Opal at the lake'
    applyMediaRules(b.t)
    expect(m.category).toBe('portrait')
    expect(m.recordOf).toBeUndefined()
  })
})

describe('a person’s own choice', () => {
  it('overrides the rules and survives them being run again', () => {
    const b = family()
    const m = picture(b, 'Baptism day, 1962', of(1))
    applyMediaRules(b.t)
    expect(mediaLabel(m)).toBe('Baptism record')
    const tree = withChoices(b.t, { [m.id]: 'photo' })
    expect(tree).not.toBe(b.t)
    expect(mediaLabel(tree.media[m.id])).toBe('Photo')
    expect(isPortrait(tree.media[m.id])).toBe(true)
    // The stored tree is untouched, and a pack made from the chosen tree keeps the choice
    expect(mediaLabel(b.t.media[m.id])).toBe('Baptism record')
    const packed = structuredClone(tree)
    applyMediaRules(packed)
    expect(mediaLabel(packed.media[m.id])).toBe('Photo')
  })

  it('drops a choice from a pack that no person could have made', () => {
    const b = family()
    const m = picture(b, '1900 census', of(1), { chosen: true, category: 'record', recordOf: 'Nonsense' as never })
    const doc = picture(b, '', of(1), { kind: 'document', file: 'a.html', chosen: true, category: 'portrait' })
    applyMediaRules(b.t)
    expect(m).toMatchObject({ category: 'record', recordOf: 'Census' })
    expect(m.chosen).toBeUndefined()
    expect(doc.category).toBe('document')
  })

  it('can name any kind, and ignores what it cannot apply', () => {
    const b = family()
    const m = picture(b, 'Opal, 1920', of(1))
    const doc = picture(b, '', of(1), { kind: 'document', file: 'a.html' })
    applyMediaRules(b.t)
    expect(mediaLabel(withChoice(m, 'Obituary'))).toBe('Obituary')
    expect(mediaLabel(withChoice(m, 'gravestone'))).toBe('Gravestone')
    expect(mediaLabel(withChoice(withChoice(m, 'Census'), 'record'))).toBe('Record')
    expect(withChoices(b.t, {})).toBe(b.t)
    expect(withChoices(b.t, { [doc.id]: 'photo', 999: 'photo', [m.id]: 'nonsense' as never })).toBe(b.t)
  })

  it('groups pictures by what they are, records in a fixed order', () => {
    const b = family()
    const items = [picture(b, 'Census 1900', of(1)), picture(b, 'Opal', of(1)), picture(b, 'Birth record', of(1)), picture(b, 'Parish register', of(1)), picture(b, 'Finch headstone', of(1))]
    applyMediaRules(b.t)
    const groups = items.map(mediaGroup).sort((x, y) => x.order - y.order)
    expect(groups.map((g) => g.title)).toEqual(['Photos', 'Gravestones', 'Birth records', 'Census pages', 'Other records'])
  })
})

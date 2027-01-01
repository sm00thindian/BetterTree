import { describe, expect, it } from 'vitest'
import { PERIODS, ancestorsByAdoption, birthAncestors, proofCount, proofLine, proofTable, serviceIn } from '../lineage'
import { connect, directPath } from '../kinship'
import type { Person } from '../model'
import { parseRMDate } from '../rmdate'
import { TreeBuilder, yearDate } from './fixtures'

const [REVOLUTION, EARLY] = PERIODS
const undated = parseRMDate('.')

/** 1 is the descendant; each next person is a parent of the one before, born in the year given */
function line(...born: number[]) {
  const b = new TreeBuilder()
  born.forEach((y, i) => b.person(i + 1, `P${i + 1}`, 'Ashdown', 'M', yearDate(y), y < 1900 ? yearDate(y + 70) : undefined))
  born.slice(1).forEach((_, i) => b.family(i + 2, undefined, [i + 1]))
  return b
}
const place = (b: TreeBuilder, event: number, country: string) => {
  const id = Object.keys(b.t.places).length + 1
  b.t.places[id] = { id, name: country, parts: [country], key: `|${id}`, country }
  b.t.events[event].placeId = id
}
const cite = (b: TreeBuilder, title: string) => {
  const id = Object.keys(b.t.sources).length + 1
  b.t.sources[id] = { id, name: title, citationIds: [id] }
  b.t.citations[id] = { id, sourceId: id, urls: [] }
  return id
}
const look = (b: TreeBuilder, period = REVOLUTION) => {
  const r = serviceIn(b.t, birthAncestors(b.t, 1), period, (id) => b.t.places[id ?? -1]?.country)
  return { recorded: r.recorded.map((c) => c.person.id), evidence: r.recorded.flatMap((c) => c.evidence), leads: r.leads.map((l) => [l.person.id, l.hint, l.reason]) }
}
const service = (b: TreeBuilder, id: number, type: string, date = undated, details = '') => {
  const e = b.event(id, type, date)
  b.t.events[e].details = details
  return e
}

describe('birthAncestors', () => {
  it('follows birth only, and counts who an adoption leaves out', () => {
    const b = line(1950, 1920, 1890)
    b.t.families[2].ties = { 2: { father: 'adopted' } }
    const found = birthAncestors(b.t, 1)
    expect(found.map((a) => [a.person.id, a.generation, a.path.map((p) => p.id)])).toEqual([[2, 1, [1, 2]]])
    expect(ancestorsByAdoption(b.t, 1, found)).toBe(1)
  })
})

describe('serviceIn', () => {
  it('takes a service fact dated in the period in the United States', () => {
    const b = line(1800, 1750)
    place(b, service(b, 2, 'Military', yearDate(1777)), 'United States')
    expect(look(b).recorded).toEqual([2])
    expect(look(b, EARLY).recorded).toEqual([])
  })

  it('leaves out service elsewhere or on another side', () => {
    const b = line(1800, 1750)
    place(b, service(b, 2, 'Military', yearDate(1777)), 'United Kingdom')
    expect(look(b).recorded).toEqual([])
    const c = line(1800, 1750)
    place(c, service(c, 2, 'Military', yearDate(1777), 'Loyalist regiment'), 'United States')
    expect(look(c)).toMatchObject({ recorded: [], leads: [] })
  })

  it('reads the war from the wording whatever the date, and never from the date of a pension', () => {
    const b = line(1800, 1755)
    service(b, 2, 'Pension', yearDate(1812), 'Revolutionary War, private')
    expect([look(b).recorded, look(b, EARLY).recorded]).toEqual([[2], []])
    const c = line(1800, 1755)
    place(c, service(c, 2, 'Pension', yearDate(1812)), 'United States')
    expect([look(c).recorded, look(c, EARLY).recorded]).toEqual([[], []])
    expect(look(c).leads).toEqual([[2, true, 'Pension recorded, with nothing to say which years']])
  })

  it('counts a source that names the war, only for someone old enough to have served', () => {
    // A membership application is cited for the descendant as well as the patriot
    const b = line(1950, 1850, 1800, 1750)
    const c = cite(b, 'Sons of the American Revolution Membership Applications')
    for (const id of [2, 3, 4]) b.t.people[id].citationIds.push(c)
    expect(look(b)).toMatchObject({ recorded: [4], evidence: [{ text: 'Named in Sons of the American Revolution Membership Applications' }] })
  })

  it('says which service was in the War of 1812 itself', () => {
    const b = line(1850, 1785, 1755)
    place(b, service(b, 2, 'Military', yearDate(1813)), 'United States')
    place(b, service(b, 3, 'Military', yearDate(1790)), 'United States')
    expect(look(b, EARLY).evidence.map((e) => e.label)).toEqual(['War of 1812', undefined])
  })

  it('keeps people who were only the right age and place apart, after those with a hint', () => {
    const b = line(1850, 1800, 1755, 1730)
    place(b, b.event(3, 'Residence', yearDate(1776)), 'United States')
    b.t.people[4].note = 'Said to have been in the Revolutionary War.'
    expect(look(b)).toMatchObject({ recorded: [], leads: [[4, true, 'The notes mention the Revolution'], [3, false, 'Aged 20 to 28, and in the United States']] })
  })

  it('keeps dated service whose details go on to note a pension', () => {
    const b = line(1800, 1750)
    place(b, service(b, 2, 'Military', yearDate(1777), 'Private, militia; pension S.123'), 'United States')
    expect(look(b).recorded).toEqual([2])
    const c = line(1800, 1755)
    place(c, service(c, 2, 'Military', yearDate(1813), 'Widow’s pension'), 'United States')
    expect(look(c, EARLY).recorded).toEqual([])
  })

  it('does not offer a pension for one war as a lead for the other', () => {
    const b = line(1800, 1755)
    b.t.events[service(b, 2, 'Pension', yearDate(1832))].citationIds.push(cite(b, 'Revolutionary War Pension Files'))
    expect([look(b).recorded, look(b, EARLY)]).toMatchObject([[2], { recorded: [], leads: [] }])
  })

  it('goes by the date of service when only a society’s own papers name the other war', () => {
    const b = line(1850, 1765)
    const e = service(b, 2, 'Military', yearDate(1813))
    place(b, e, 'United States')
    b.t.events[e].citationIds.push(cite(b, 'Sons of the American Revolution Membership Applications'))
    expect(look(b, EARLY).evidence.map((x) => x.text)).toEqual(['Military · 1813'])
    expect(look(b).evidence.map((x) => x.text)).toEqual(['Named in Sons of the American Revolution Membership Applications'])
  })

  it('takes no source about the other side, or cited for service on it, as a sign of service', () => {
    for (const [details, title] of [['', 'Loyalists of the American Revolution'], ['Loyalist regiment', 'American Revolution muster rolls']]) {
      const b = line(1800, 1750)
      const e = service(b, 2, 'Military', yearDate(1777), details)
      place(b, e, 'United States')
      b.t.events[e].citationIds.push(cite(b, title))
      expect(look(b)).toMatchObject({ recorded: [], leads: [] })
    }
  })

  it('tells where someone fought, and whom, from the side they were on', () => {
    for (const [details, recorded] of [['Continental Army, expedition to Canada', [2]], ['Revolutionary War, captured by the British Army', [2]], ['Revolutionary War, Canadian militia', []]] as const) {
      const b = line(1800, 1750)
      place(b, service(b, 2, 'Military', yearDate(1776), details), 'United States')
      expect(look(b).recorded, details).toEqual(recorded)
    }
  })

  it('gives dated service as a lead when the tree places the person nowhere', () => {
    const b = line(1800, 1750)
    service(b, 2, 'Military', yearDate(1777))
    expect(look(b)).toMatchObject({ recorded: [], leads: [[2, true, 'Military recorded (1777), with nothing to say where']] })
    place(b, b.t.people[2].birthEventId!, 'Norway')
    expect(look(b).leads).toEqual([])
  })

  it('does not take a cited title as service for someone born long before, or with no dates', () => {
    const b = line(1800, 1750, 1650)
    b.person(4, 'P4', 'Ashdown', 'M').family(4, undefined, [3])
    b.t.people[3].eventIds = b.t.people[3].eventIds.filter((id) => id !== b.t.people[3].deathEventId)
    delete b.t.people[3].deathEventId
    const c = cite(b, 'Sons of the American Revolution Membership Applications')
    for (const id of [2, 3, 4]) b.t.people[id].citationIds.push(c)
    expect(look(b).recorded).toEqual([2])
  })

  it('reads every year of service that ran from one to another, and the battle of 1774', () => {
    const b = line(1800, 1750)
    place(b, service(b, 2, 'Military', parseRMDate('DS+17740000..+17810000..')), 'United States')
    expect([look(b).recorded, look(b, EARLY).recorded]).toEqual([[2], []])
    const c = line(1800, 1750)
    service(c, 2, 'Military', yearDate(1774), 'Battle of Point Pleasant')
    expect(look(c).recorded).toEqual([2])
  })

  it('keeps recorded service of someone born "before" or dead "after" a year', () => {
    for (const [born, died] of [['D.+17500000..+00000000..', 'DA+17700000..+00000000..'], ['DB+17800000..+00000000..', 'D.+18200000..+00000000..']]) {
      const b = new TreeBuilder().person(1, 'P1', 'Ashdown', 'M', yearDate(1800), yearDate(1870)).person(2, 'P2', 'Ashdown', 'M', parseRMDate(born), parseRMDate(died))
      b.family(2, undefined, [1])
      place(b, service(b, 2, 'Military', yearDate(1777)), 'United States')
      expect(look(b).recorded, `${born} ${died}`).toEqual([2])
    }
  })

  it('takes no hint from land granted before the period', () => {
    const b = line(1760, 1722)
    place(b, service(b, 2, 'Land Grant', yearDate(1745)), 'United States')
    expect(look(b).leads).toEqual([[2, false, 'Aged 53 to 61, and in the United States']])
  })

  it('leaves out someone recorded on the other side though a note mentions the war', () => {
    const b = line(1800, 1750)
    service(b, 2, 'Military', yearDate(1777), 'Loyalist regiment')
    b.t.people[2].note = 'Went north after the American Revolution.'
    expect(look(b)).toMatchObject({ recorded: [], leads: [] })
  })
})

describe('proofLine', () => {
  it('finds the source where a marriage is recorded twice, or a cited death has no date', () => {
    const b = line(1950, 1850)
    b.event(1, 'Marriage', yearDate(1948), 'family')
    b.t.events[b.event(1, 'Marriage', yearDate(1948), 'family')].citationIds.push(cite(b, 'Marriages'))
    const p = b.t.people[2]
    b.t.events[p.deathEventId!].date = undated
    b.t.events[p.deathEventId!].citationIds.push(cite(b, 'Deaths'))
    p.burialEventId = b.event(2, 'Burial', yearDate(1920))
    expect(proofLine(b.t, birthAncestors(b.t, 1)[0].path)[1].items.map((i) => `${i.step} ${i.status}`)).toEqual(['Birth unsourced', 'Marriage sourced', 'Death sourced'])
  })

  it('says in the file when a parent is not one by birth', () => {
    const b = line(1950, 1850)
    b.t.families[1].ties = { 1: { father: 'adopted' } }
    const rows = proofTable(b.t, proofLine(b.t, [b.t.people[1], b.t.people[2]]), (p) => p.fullName, () => false)
    expect(rows.map((r) => r.at(-1))).toEqual(['Relationship to the person before', '', 'Adoptive father', 'Adoptive father', 'Adoptive father'])
  })

  it('asks for each birth and death, and the marriage each child on the line was born to', () => {
    const b = line(1950, 1890, 1850)
    b.t.events[b.t.people[2].birthEventId!].citationIds.push(cite(b, 'County births'))
    b.event(1, 'Marriage', yearDate(1948), 'family')
    const steps = proofLine(b.t, birthAncestors(b.t, 1)[1].path)
    expect(steps.map((s) => s.items.map((i) => `${i.step} ${i.status}`))).toEqual([
      ['Birth unsourced'],
      ['Birth sourced', 'Marriage unsourced', 'Death unsourced'],
      ['Birth unsourced', 'Marriage missing', 'Death unsourced'],
    ])
    expect(proofCount(steps)).toEqual({ sourced: 1, total: 7 })
    const rows = proofTable(b.t, steps, (p) => p.fullName, (p) => p.id === 1)
    expect(rows[1]).toEqual([1, 'P1 Ashdown', '', '', '', '', '', '', ''])
    expect(rows[2]).toEqual([2, 'P2 Ashdown', 'Birth', 'Sourced', 'Birth', '1890', '', 'County births', 'Father'])
  })

  it('reads a direct line from the descendant up, whichever end it was asked from', () => {
    const b = line(1950, 1920, 1890)
    const ids = (p?: Person[]) => p?.map((x) => x.id)
    expect(ids(directPath(connect(b.t, 1, 3)[0].line!))).toEqual([1, 2, 3])
    expect(ids(directPath(connect(b.t, 3, 1)[0].line!))).toEqual([1, 2, 3])
  })
})

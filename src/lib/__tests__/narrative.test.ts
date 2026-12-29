import { describe, expect, it } from 'vitest'
import { narrative } from '../narrative'
import { parseRMDate } from '../rmdate'
import { TreeBuilder, yearDate } from './fixtures'

const undated = parseRMDate('.')
const story = (b: TreeBuilder, id = 1) => narrative(b.t, b.t.people[id], (p) => p?.fullName ?? 'Unknown')
/** What each sentence is about, in the order they are told */
const order = (b: TreeBuilder) => story(b).map((s) => /born|military|worked|lived|married \w+|died|probated/.exec(s)?.[0])

function couple() {
  return new TreeBuilder()
    .person(1, 'Amos', 'Tarn', 'M', yearDate(1844, 12, 3), yearDate(1911, 12, 21))
    .person(2, 'Nell', 'Orrin', 'F')
    .person(3, 'Ida', 'Tarn', 'F', yearDate(1869))
}

describe('narrative', () => {
  it('tells a marriage in its place among the dated facts', () => {
    const b = couple()
    b.event(1, 'Residence', yearDate(1905, 7, 13))
    b.event(1, 'Occupation', yearDate(1900, 7, 11))
    b.event(1, 'Military', yearDate(1862, 9, 4))
    b.event(b.family(1, 2, [3]), 'Marriage', yearDate(1868, 2, 26), 'family')
    expect(order(b)).toEqual(['born', 'military', 'married Nell', 'worked', 'lived', 'died'])
    expect(story(b)[2]).toBe('He married Nell Orrin on 26 Feb 1868; they had 1 recorded child.')
  })

  it('tells an undated marriage before the first child, and one with nothing to date it last', () => {
    const b = couple().person(4, 'Una', 'Pell', 'F')
    b.event(1, 'Military', yearDate(1862))
    b.event(1, 'Residence', yearDate(1905))
    b.family(1, 4, [])
    b.event(b.family(1, 2, [3]), 'Marriage', undated, 'family')
    expect(order(b)).toEqual(['born', 'military', 'married Nell', 'lived', 'married Una', 'died'])
  })

  it('tells several marriages in date order', () => {
    const b = couple().person(4, 'Una', 'Pell', 'F')
    b.event(b.family(1, 4, []), 'Marriage', yearDate(1890), 'family')
    b.event(b.family(1, 2, [3]), 'Marriage', yearDate(1868), 'family')
    expect(order(b)).toEqual(['born', 'married Nell', 'married Una', 'died'])
  })

  it('tells probate after the death', () => {
    const b = couple()
    b.event(1, 'Probate', yearDate(1912))
    expect(order(b)).toEqual(['born', 'died', 'probated'])
  })

  it('tells the dated one of two births, whichever was entered first', () => {
    const b = new TreeBuilder().person(1, 'Amos', 'Tarn', 'M', undated)
    b.event(1, 'Birth', yearDate(1844, 12, 3))
    expect(story(b)).toEqual(['Amos Tarn was born on 3 Dec 1844.'])
  })

  it('tells a baptism with a place but no date before the marriage', () => {
    const b = couple()
    b.t.places[1] = { id: 1, name: 'Wexmoor' } as (typeof b.t.places)[number]
    b.t.events[b.event(1, 'Baptism', undated)].placeId = 1
    b.event(b.family(1, 2, [3]), 'Marriage', yearDate(1868), 'family')
    expect(story(b)[1]).toBe('Amos was baptized in Wexmoor.')
    expect(story(b)[2]).toMatch(/^He married Nell/)
  })
})

import { describe, expect, it } from 'vitest'
import { placesAsLookedUp } from '../geocode'
import { geocodeQuery, inferCountry, placeKey, placesByContext, regionsOf, sameLocality, sameTown, splitPlace } from '../places'
import { TreeBuilder, yearDate } from './fixtures'

describe('places', () => {
  it('infers countries from states, provinces, abbreviations and regions', () => {
    expect(inferCountry('Springfield, Sangamon, Illinois, USA')).toBe('United States')
    expect(inferCountry('Kingston, Frontenac, Ont, Can')).toBe('Canada')
    expect(inferCountry('Lincoln, Neb.')).toBe('United States')
    expect(inferCountry('Erbach, Starkenburg, Hesse')).toBe('Germany')
    expect(inferCountry('Some Village Cosenza Italy')).toBe('Italy')
    expect(inferCountry('Somewhere')).toBeUndefined()
  })
  it('groups spelling variants under one key', () => {
    const a = placeKey('Sainte-Anne-des-Monts, Gaspé, Québec, Canada')
    const b = placeKey('Ste Anne des Monts, Quebec, Can')
    expect(a).toBe(b)
    expect(placeKey('Saint Paul, Minnesota, USA')).not.toBe(placeKey('Saint Paul, Alberta, Canada'))
  })
  it('tells same-named towns apart even when they share a key', () => {
    expect(placeKey('Salem, Essex, Massachusetts, USA')).toBe(placeKey('Salem, Marion, Oregon, USA'))
    expect(sameLocality('Salem, Essex, Massachusetts, USA', 'Salem, Marion, Oregon, USA')).toBe(false)
    expect(sameLocality('Salem, Essex Co., Massachusetts, USA', 'Salem, Massachusetts')).toBe(true)
    expect(sameLocality('Sainte-Anne-des-Monts, Gaspé, Québec, Canada', 'Ste Anne des Monts, Quebec, Can')).toBe(true)
  })
  it('reads what a name says after its town, ending in the state, province or county', () => {
    expect(regionsOf('Norfolk, Norfolk City, VA')).toEqual(['norfolk city', 'virginia'])
    expect(regionsOf('Norfolk, Virginia, U.S.A.')).toEqual(['virginia'])
    expect(regionsOf('Salem, Mass.')).toEqual(['massachusetts'])
    expect(regionsOf('Cheyenne, WY')).toEqual(['wyoming'])
    expect(regionsOf('Trois-Rivières, Qué., Canada')).toEqual(['quebec'])
    expect(regionsOf("St. John's, Newfoundland and Labrador, Canada")).toEqual(regionsOf("St. John's, NL"))
    expect(regionsOf('Sevilla, Andalucía, España')).toEqual(['andalucia'])
    // Too brief to say
    expect(regionsOf('Norfolk, USA')).toEqual([])
    expect(regionsOf('Norfolk')).toEqual([])
    // A town's own name is never read as a state
    expect(regionsOf('Ore, Sussex, England')).toEqual(['sussex'])
  })
  it('tells towns of one name apart by the region each is in', () => {
    const same = (a: string, b: string) => sameTown(regionsOf(a), regionsOf(b))
    expect(same('Norfolk, Virginia, USA', 'Norfolk, Madison, Nebraska')).toBe(false)
    expect(same('Charleston, Virginia', 'Charleston, West Virginia')).toBe(false)
    expect(same('Newport, Essex, England', 'Newport, East Sussex, England')).toBe(false)
    // A different county, a short form or a dropped letter is still the same region
    expect(same('Montreal, Hochelaga, Quebec', 'Montréal, Île-de-Montréal, Québec, Canada')).toBe(true)
    expect(same('Boston, Lincs, England', 'Boston, Lincolnshire, England')).toBe(true)
    expect(same('Salem, Massachusets', 'Salem, Essex, Massachusetts, USA')).toBe(true)
    // One name may stop a level short of the other
    expect(same('Springfield, Sangamon, Illinois, USA', 'Springfield, Sangamon, USA')).toBe(true)
    expect(same('Aprigliano, Cosenza, Calabria, Italy', 'Aprigliano, Cosenza, Italy')).toBe(true)
    // But not where a county in one state is named after another state
    expect(same('Dover, Delaware, Ohio', 'Dover, Delaware')).toBe(false)
    // A name that says no region is not known to be either
    expect(same('Norfolk, USA', 'Norfolk, Virginia, USA')).toBe(false)
  })
  it('expands abbreviations for geocoding', () => {
    expect(geocodeQuery('Kingston, Frontenac District, Ont, Can')).toBe('Kingston, Frontenac, Ontario, Canada')
  })
})

// Fictional families only.
describe('a place written too briefly to say where it is', () => {
  /** Ezra (1) with wife Mara (2) and child Wren (3); Jude (4) is unrelated. Places are added by name. */
  function setup() {
    const b = new TreeBuilder()
    b.person(1, 'Ezra', 'Ashby', 'M').person(2, 'Mara', 'Lisle', 'F').person(3, 'Wren', 'Ashby', 'F').person(4, 'Jude', 'Corwin', 'M')
    b.family(1, 2, [3])
    const place = (name: string) => {
      const id = Object.keys(b.t.places).length + 1
      b.t.places[id] = { id, name, parts: splitPlace(name), country: inferCountry(name), key: placeKey(name) }
      return id
    }
    const at = (personId: number, placeId: number, type = 'Residence') => (b.t.events[b.event(personId, type, yearDate(1950))].placeId = placeId)
    return { b, place, at }
  }

  it('means the fuller place the same person has', () => {
    const { b, place, at } = setup()
    const brief = place('Odessa')
    const texas = place('Odessa, Ector, Texas, USA')
    at(1, brief)
    at(1, texas, 'Death')
    expect(placesByContext(b.t)).toEqual(new Map([[brief, texas]]))
    // It is looked up under the fuller name, and keeps its own id
    expect(placesAsLookedUp(b.t).get(brief)).toMatchObject({ id: brief, name: 'Odessa, Ector, Texas, USA', fromContext: true })
    expect(placesAsLookedUp(b.t).get(texas)).toMatchObject({ id: texas, name: 'Odessa, Ector, Texas, USA' })
  })

  it('or the one their close family has, counting two spellings of a town as one', () => {
    const { b, place, at } = setup()
    const brief = place('Odessa')
    const texas = place('Odessa, Ector, Texas, USA')
    const spelled = place('Odessa, Ector County, Texas, United States of America')
    at(3, brief)
    at(1, texas)
    at(1, spelled)
    at(2, texas)
    expect(placesByContext(b.t)).toEqual(new Map([[brief, texas]]))
  })

  it('is left alone when only an unrelated person has the fuller place', () => {
    const { b, place, at } = setup()
    const brief = place('Paris')
    at(1, brief)
    at(4, place('Paris, Lamar, Texas, USA'))
    expect(placesByContext(b.t).size).toBe(0)
    expect(placesAsLookedUp(b.t).get(brief)).toMatchObject({ name: 'Paris' })
  })

  it('is left alone when its people lived in two towns of that name', () => {
    const { b, place, at } = setup()
    const brief = place('Odessa')
    at(1, brief)
    at(1, place('Odessa, Ector, Texas, USA'))
    at(1, place('Odessa, Lincoln, Washington, USA'))
    expect(placesByContext(b.t).size).toBe(0)
  })

  it('never reads a state or a country as a town in it, or a different town', () => {
    const { b, place, at } = setup()
    // "Texas" already says where it is; "Odessa" is not "Odessa Mills"
    at(1, place('Texas'))
    at(1, place('Odessa'))
    at(1, place('Odessa Mills, Ector, Texas, USA'))
    at(1, place('Midland, Texas, USA'))
    // A town is not the county named after it
    at(1, place('Kearney'))
    at(1, place('Kearney County, Nebraska, USA'))
    expect(placesByContext(b.t).size).toBe(0)
  })

  it('follows a couple’s marriage place too', () => {
    const { b, place } = setup()
    const brief = place('Odessa')
    const texas = place('Odessa, Ector, Texas, USA')
    b.t.events[b.event(1, 'Marriage', yearDate(1948), 'family')].placeId = texas
    b.t.events[b.event(3, 'Birth', yearDate(1950))].placeId = brief
    expect(placesByContext(b.t)).toEqual(new Map([[brief, texas]]))
  })
})

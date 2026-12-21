import { describe, expect, it } from 'vitest'
import { geocodeQuery, inferCountry, placeKey, sameLocality } from '../places'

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
  it('expands abbreviations for geocoding', () => {
    expect(geocodeQuery('Kingston, Frontenac District, Ont, Can')).toBe('Kingston, Frontenac, Ontario, Canada')
  })
})

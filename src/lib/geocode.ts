import type { Place, TreeData } from './model'
import { geocodeQuery, placesByContext, sameLocality, splitPlace } from './places'
import { cacheGet, cacheGetPrefix, cacheSet } from './storage'

// Free geocoding through OpenStreetMap Nominatim (https://nominatim.org).
// Usage policy: ≤1 request/second, cache results, attribute OSM. Only place
// names are sent, never names of people.

export interface GeoResult {
  lat: number
  lng: number
  label: string
  country?: string
  state?: string
  /** "en:Sault Ste. Marie, Ontario"-style Wikipedia reference from OSM tags */
  wikipedia?: string
  wikidata?: string
  /** True when only a broader region (e.g. county) could be found */
  approximate?: boolean
}

const PREFIX = 'geo:'

/** Places that can be looked up. One with a blank name is never sent, so nothing should count it as waiting. */
export const locatablePlaces = (t: TreeData) => Object.values(t.places).filter((pl) => pl.name.trim())
const ENDPOINT = 'https://nominatim.openstreetmap.org/search'

interface NominatimHit {
  lat: string
  lon: string
  display_name: string
  address?: { country?: string; state?: string }
  extratags?: { wikipedia?: string; wikidata?: string }
}

async function nominatim(q: string, signal?: AbortSignal): Promise<GeoResult | null> {
  const url = `${ENDPOINT}?${new URLSearchParams({
    q,
    format: 'jsonv2',
    limit: '1',
    addressdetails: '1',
    extratags: '1',
    'accept-language': 'en',
  })}`
  const res = await fetch(url, { signal, headers: { Accept: 'application/json' } })
  if (res.status === 429) throw new Error('rate-limited')
  // Blocked or broken service: stop the run, so the caller never caches this as "place not found"
  if (res.status === 403 || res.status >= 500) throw new Error(`Geocoding service answered ${res.status}`)
  if (!res.ok) return null
  const hits = (await res.json()) as NominatimHit[]
  const h = hits[0]
  if (!h) return null
  return {
    lat: Number(h.lat),
    lng: Number(h.lon),
    label: h.display_name,
    country: h.address?.country,
    state: h.address?.state,
    wikipedia: h.extratags?.wikipedia,
    wikidata: h.extratags?.wikidata,
  }
}

export const loadGeocodeCache = () => cacheGetPrefix<GeoResult | null>(PREFIX)

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms)
    signal?.addEventListener('abort', () => {
      clearTimeout(t)
      reject(new DOMException('Aborted', 'AbortError'))
    })
  })

/**
 * Geocode places (most-used first), reusing results across spelling variants
 * that share a Place.key. Calls onResult for every place as it resolves.
 */
export async function geocodePlaces(
  places: Place[],
  onResult: (placeId: number, r: GeoResult | null, done: number, total: number) => void,
  signal?: AbortSignal,
) {
  const byKey = new Map<string, { name: string; result: GeoResult }[]>()
  let done = 0
  for (const pl of places) {
    if (signal?.aborted) return
    const q = geocodeQuery(pl.name)
    let result: GeoResult | null | undefined = await cacheGet<GeoResult | null>(PREFIX + q)
    if (result === undefined) {
      // A key is only the first part and the country, so same-named towns share one: reuse only a spelling of this very place
      result = pl.key.startsWith('|') ? undefined : byKey.get(pl.key)?.find((x) => sameLocality(x.name, pl.name))?.result
      if (!result) {
        result = await nominatim(q, signal)
        await sleep(1100, signal)
        // Fall back to the broader region ("Erlau, Dieburg, Hesse" → "Dieburg, Hesse")
        const parts = splitPlace(q)
        if (!result && parts.length > 2) {
          const broader = await nominatim(parts.slice(1).join(', '), signal)
          await sleep(1100, signal)
          if (broader) result = { ...broader, approximate: true }
        }
      }
      // Saved under this spelling whether it was looked up or reused, so the place still counts as located after a reload
      await cacheSet(PREFIX + q, result)
    }
    if (result) byKey.set(pl.key, [...(byKey.get(pl.key) ?? []), { name: pl.name, result }])
    onResult(pl.id, result, ++done, places.length)
  }
}

export function geoKey(pl: Place) {
  return geocodeQuery(pl.name)
}

/**
 * Every place as it should be looked up, by place id: under its own name, or
 * for a name too brief to say where it is, under the fuller place the tree's
 * own context gives it (`placesByContext`). The id stays the place's own, so
 * results land on the right place.
 */
export function placesAsLookedUp(t: TreeData): Map<number, Place & { fromContext?: true }> {
  const context = placesByContext(t)
  const out = new Map<number, Place & { fromContext?: true }>()
  for (const pl of Object.values(t.places)) {
    const meant = t.places[context.get(pl.id) ?? -1]
    out.set(pl.id, meant ? { ...meant, id: pl.id, fromContext: true } : pl)
  }
  return out
}

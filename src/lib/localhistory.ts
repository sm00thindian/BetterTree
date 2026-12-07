import { cacheGet, cacheSet } from './storage'

// Local history from Wikidata (free SPARQL endpoint): notable events, and
// institutions founded (churches, schools, cemeteries…), in the towns where a
// person lived, during their lifetime. Only Wikidata place IDs and years are
// sent. Results need an English Wikipedia article, which filters out trivia.

export interface LocalEvent {
  qid: string
  year: number
  title: string
  description?: string
  url?: string
  kind: 'event' | 'founded'
  placeQid: string
}

const ENDPOINT = 'https://query.wikidata.org/sparql'

export async function localHistory(placeQids: string[], from: number, to: number): Promise<LocalEvent[]> {
  const qids = [...new Set(placeQids.filter((q) => /^Q\d+$/.test(q)))].slice(0, 4).sort()
  if (!qids.length) return []
  const key = `wd:local:${qids.join(',')}:${from}:${to}`
  const hit = await cacheGet<LocalEvent[]>(key)
  if (hit) return hit
  const query = `
SELECT DISTINCT ?item ?itemLabel ?date ?desc ?article ?kind ?place WHERE {
  VALUES ?place { ${qids.map((q) => `wd:${q}`).join(' ')} }
  { ?item wdt:P276 ?place } UNION { ?item wdt:P131 ?place }
  { ?item wdt:P585 ?date BIND("event" AS ?kind) } UNION { ?item wdt:P580 ?date BIND("event" AS ?kind) } UNION { ?item wdt:P571 ?date BIND("founded" AS ?kind) }
  FILTER(YEAR(?date) >= ${Math.floor(from)} && YEAR(?date) <= ${Math.ceil(to)})
  ?article schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> .
  OPTIONAL { ?item schema:description ?desc FILTER(LANG(?desc) = "en") }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en,fr,de,it,es". }
} ORDER BY ?date LIMIT 80`
  const res = await fetch(`${ENDPOINT}?${new URLSearchParams({ query, format: 'json' })}`, {
    headers: { Accept: 'application/sparql-results+json' },
  })
  if (!res.ok) throw new Error('Wikidata is busy. Try again shortly.')
  const json = (await res.json()) as {
    results: { bindings: Record<string, { value: string } | undefined>[] }
  }
  const seen = new Set<string>()
  const out: LocalEvent[] = []
  for (const b of json.results.bindings) {
    const qid = b.item!.value.split('/').pop()!
    if (seen.has(qid)) continue
    seen.add(qid)
    const year = Number(b.date!.value.slice(0, b.date!.value.startsWith('-') ? 5 : 4))
    const title = b.itemLabel?.value ?? qid
    if (!Number.isFinite(year) || /^Q\d+$/.test(title)) continue
    out.push({
      qid,
      year,
      title,
      description: b.desc?.value,
      url: b.article?.value,
      kind: b.kind?.value === 'founded' ? 'founded' : 'event',
      placeQid: b.place!.value.split('/').pop()!,
    })
  }
  await cacheSet(key, out)
  return out
}

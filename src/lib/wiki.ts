import { cacheGet, cacheSet } from './storage'

// Free Wikipedia REST lookups, used for place and surname context. Called only
// on demand from a page, and cached in IndexedDB.

export interface WikiSummary {
  title: string
  extract: string
  url: string
  thumbnail?: string
  lang: string
}

interface RestSummary {
  type: string
  title: string
  extract: string
  content_urls?: { desktop?: { page?: string } }
  thumbnail?: { source: string }
}

async function summary(lang: string, title: string): Promise<WikiSummary | null> {
  const res = await fetch(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, '_'))}`)
  if (res.status === 404) return null
  // Anything else that isn't a page (rate limit, outage) is a failed lookup, not "no article"
  if (!res.ok) throw new Error(`Wikipedia answered ${res.status}`)
  const j = (await res.json()) as RestSummary
  if (j.type === 'disambiguation' || !j.extract) return null
  return {
    title: j.title,
    extract: j.extract,
    url: j.content_urls?.desktop?.page ?? `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title)}`,
    thumbnail: j.thumbnail?.source,
    lang,
  }
}

async function cached(key: string, fn: () => Promise<WikiSummary | null>) {
  const hit = await cacheGet<WikiSummary | null>(key)
  if (hit !== undefined) return hit
  // A lookup that failed (offline, rate limit) is not an answer: it is left uncached so the next try can succeed
  const v = await fn().catch(() => undefined)
  if (v !== undefined) await cacheSet(key, v)
  return v ?? null
}

/** Summary for an OSM "lang:Title" Wikipedia tag, or a plain English title. */
export function placeSummary(ref: string) {
  const m = /^([a-z-]{2,12}):(.+)$/.exec(ref)
  const [lang, title] = m ? [m[1], m[2]] : ['en', ref]
  return cached(`wiki:place:${lang}:${title}`, async () => {
    // Prefer the English article when OSM points to another language
    if (lang !== 'en') {
      const en = await summary('en', title)
      if (en) return en
    }
    return summary(lang, title)
  })
}

/** Surname origin article, e.g. "Miller (surname)". */
export function surnameSummary(surname: string) {
  const s = surname.trim()
  return cached(`wiki:surname:${s.toLowerCase()}`, async () => {
    for (const title of [`${s} (surname)`, `${s} (name)`, `${s} (family name)`]) {
      const r = await summary('en', title)
      if (r) return r
    }
    return null
  })
}

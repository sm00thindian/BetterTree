import type { Place, TreeData } from './model'

// Place-name helpers: country inference and spelling-variant grouping.

const US_STATES = [
  'alabama', 'alaska', 'arizona', 'arkansas', 'california', 'colorado', 'connecticut', 'delaware', 'florida',
  'georgia', 'hawaii', 'idaho', 'illinois', 'indiana', 'iowa', 'kansas', 'kentucky', 'louisiana', 'maine',
  'maryland', 'massachusetts', 'michigan', 'minnesota', 'mississippi', 'missouri', 'montana', 'nebraska',
  'nevada', 'new hampshire', 'new jersey', 'new mexico', 'new york', 'north carolina', 'north dakota', 'ohio',
  'oklahoma', 'oregon', 'pennsylvania', 'rhode island', 'south carolina', 'south dakota', 'tennessee', 'texas',
  'utah', 'vermont', 'virginia', 'washington', 'west virginia', 'wisconsin', 'wyoming', 'district of columbia',
]
/** A state written short the long way ("Mass", "Penna"), by its full name */
const US_LONG_ABBR: Record<string, string> = {
  neb: 'nebraska', nebr: 'nebraska', okla: 'oklahoma', mich: 'michigan', wis: 'wisconsin', wisc: 'wisconsin', minn: 'minnesota',
  ill: 'illinois', ind: 'indiana', penn: 'pennsylvania', penna: 'pennsylvania', mass: 'massachusetts', conn: 'connecticut',
  tex: 'texas', kan: 'kansas', kans: 'kansas', colo: 'colorado', calif: 'california', cal: 'california', ariz: 'arizona',
  ore: 'oregon', oreg: 'oregon', wash: 'washington', tenn: 'tennessee', miss: 'mississippi', ala: 'alabama', ark: 'arkansas',
  fla: 'florida', nev: 'nevada', wyo: 'wyoming', mont: 'montana', dak: 'dakota',
}

const REGION_COUNTRY: Record<string, string> = {
  hesse: 'Germany', hessen: 'Germany', 'hesse-darmstadt': 'Germany', 'hesse-darmsta': 'Germany', starkenburg: 'Germany',
  baden: 'Germany', württemberg: 'Germany', wurttemberg: 'Germany', bayern: 'Germany', saxony: 'Germany', sachsen: 'Germany',
  hannover: 'Germany', hanover: 'Germany', westphalia: 'Germany', westfalen: 'Germany', rhineland: 'Germany', pfalz: 'Germany',
  palatinate: 'Germany', 'schleswig-holstein': 'Germany', mecklenburg: 'Germany', pommern: 'Germany', pomerania: 'Germany',
  napoli: 'Italy', naples: 'Italy', cosenza: 'Italy', calabria: 'Italy', sicily: 'Italy', sicilia: 'Italy', campania: 'Italy',
  normandie: 'France', normandy: 'France', bretagne: 'France', brittany: 'France', poitou: 'France', perche: 'France',
  'charente-maritime': 'France', aunis: 'France', saintonge: 'France', 'île-de-france': 'France', paris: 'France',
  jutland: 'Denmark', jylland: 'Denmark', zealand: 'Denmark', sjælland: 'Denmark',
}

const US_ABBR = 'al ak az ar ca co ct de fl ga hi id il in ia ks ky la me md ma mi mn ms mo mt ne nv nh nj nm ny nc nd oh ok or pa ri sc sd tn tx ut vt va wa wv wi wy dc'.split(' ')

const CA_PROVINCES = [
  'ontario', 'quebec', 'québec', 'nova scotia', 'new brunswick', 'manitoba', 'british columbia',
  'prince edward island', 'saskatchewan', 'alberta', 'newfoundland', 'newfoundland and labrador',
  'northwest territories', 'yukon', 'nunavut', 'canada west', 'canada east', 'upper canada', 'lower canada',
  'nouvelle-france', 'new france', 'acadia', 'acadie',
]
/** A province written short, by its full name */
const CA_ABBR: Record<string, string> = {
  ont: 'ontario', on: 'ontario', qc: 'quebec', que: 'quebec', pq: 'quebec', ns: 'nova scotia', nb: 'new brunswick',
  mb: 'manitoba', man: 'manitoba', bc: 'british columbia', pei: 'prince edward island', pe: 'prince edward island',
  sk: 'saskatchewan', sask: 'saskatchewan', ab: 'alberta', alta: 'alberta', nl: 'newfoundland', nfld: 'newfoundland',
}

const COUNTRY_ALIASES: Record<string, string> = {
  usa: 'United States',
  us: 'United States',
  'u.s.a': 'United States',
  'u.s.': 'United States',
  'united states': 'United States',
  'united states of america': 'United States',
  america: 'United States',
  canada: 'Canada',
  can: 'Canada',
  'british north america': 'Canada',
  france: 'France',
  'royaume de france': 'France',
  england: 'United Kingdom',
  scotland: 'United Kingdom',
  wales: 'United Kingdom',
  'united kingdom': 'United Kingdom',
  uk: 'United Kingdom',
  'great britain': 'United Kingdom',
  'northern ireland': 'United Kingdom',
  ireland: 'Ireland',
  germany: 'Germany',
  deutschland: 'Germany',
  prussia: 'Germany',
  bavaria: 'Germany',
  netherlands: 'Netherlands',
  holland: 'Netherlands',
  belgium: 'Belgium',
  switzerland: 'Switzerland',
  italy: 'Italy',
  italia: 'Italy',
  spain: 'Spain',
  españa: 'Spain',
  espana: 'Spain',
  mexico: 'Mexico',
  méxico: 'Mexico',
  poland: 'Poland',
  sweden: 'Sweden',
  norway: 'Norway',
  denmark: 'Denmark',
  finland: 'Finland',
  austria: 'Austria',
  hungary: 'Hungary',
  'czech republic': 'Czechia',
  czechia: 'Czechia',
  bohemia: 'Czechia',
  russia: 'Russia',
  ukraine: 'Ukraine',
  portugal: 'Portugal',
  philippines: 'Philippines',
  australia: 'Australia',
}

export function splitPlace(name: string): string[] {
  return name
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean)
}

export function inferCountry(name: string): string | undefined {
  const parts = splitPlace(name).map((p) => p.toLowerCase().replace(/\.$/, ''))
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i]
    if (COUNTRY_ALIASES[p]) return COUNTRY_ALIASES[p]
    if (US_STATES.includes(p)) return 'United States'
    if (CA_PROVINCES.includes(p)) return 'Canada'
    if (REGION_COUNTRY[p]) return REGION_COUNTRY[p]
    // Country named as the last word of a run-on part ("Aprigliano Cosenza Italy")
    const lastWord = p.split(/\s+/).pop() ?? ''
    if (i === parts.length - 1 && lastWord !== p && COUNTRY_ALIASES[lastWord] && lastWord.length > 3) return COUNTRY_ALIASES[lastWord]
    // Only trust abbreviations in the last two positions ("Ont", "MI")
    if (i >= parts.length - 2) {
      if (CA_ABBR[p]) return 'Canada'
      if (US_ABBR.includes(p) && parts.length > 1) return 'United States'
      if (US_LONG_ABBR[p] && parts.length > 1) return 'United States'
    }
  }
  return undefined
}

function fold(s: string) {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[-.']/g, ' ')
    .replace(/\bsainte\b/g, 'ste')
    .replace(/\bsaint\b/g, 'st')
    .replace(/\b(district|county|co|township|twp|parish|city of|ville de)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * A grouping key that collapses obvious spelling variants of the same locality:
 * "Sault Sainte Marie, Algoma, Ontario, Canada" and "Sault-Ste-Marie, Ont, Can"
 * both become "sault ste marie|Canada".
 */
export function placeKey(name: string): string {
  const parts = splitPlace(name)
  if (!parts.length) return ''
  const country = inferCountry(name) ?? '?'
  return `${fold(parts[0])}|${country}`
}

/** Parts of a place name in a form two spellings can be compared in: abbreviations expanded, filler words and accents dropped, one name per country. */
function comparableParts(name: string): string[] {
  return splitPlace(geocodeQuery(name))
    .map((p) => COUNTRY_ALIASES[p.toLowerCase().replace(/\.$/, '')]?.toLowerCase() ?? fold(p))
    .filter(Boolean)
}

/**
 * Whether two place names can be the same locality. A placeKey holds only the
 * first part and the country, so "Salem, Massachusetts" and "Salem, Oregon"
 * share one. Here every part of the shorter name must also be in the longer:
 * "Salem, Massachusetts" matches "Salem, Essex, Massachusetts, USA", not "Salem, Oregon, USA".
 */
export function sameLocality(a: string, b: string): boolean {
  const pa = comparableParts(a)
  const pb = comparableParts(b)
  const [small, large] = pa.length <= pb.length ? [pa, new Set(pb)] : [pb, new Set(pa)]
  return small.every((p) => large.has(p))
}

/** A state or province by another name: written short, or as it was called earlier. US_ABBR and US_STATES are in the same order. */
const REGION_NAMES: Record<string, string> = {
  ...Object.fromEntries(US_ABBR.map((a, i) => [a, US_STATES[i]])),
  ...US_LONG_ABBR,
  ...CA_ABBR,
  'upper canada': 'ontario', 'canada west': 'ontario', 'lower canada': 'quebec', 'canada east': 'quebec',
  'newfoundland and labrador': 'newfoundland',
}
const STATES = new Set([...US_STATES, ...CA_PROVINCES].map(fold))

/**
 * What a place name says after its town, in a form two spellings can be compared in, with the country left
 * out: "Norfolk, Norfolk City, VA" gives ['norfolk city', 'virginia'], and "Norfolk, USA" gives nothing.
 * The last of them is the region the name puts its town in.
 */
export function regionsOf(name: string): string[] {
  return splitPlace(name)
    .slice(1)
    .map((p) => p.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f.]/g, '').trim())
    .filter((p) => !COUNTRY_ALIASES[p])
    .map((p) => fold(REGION_NAMES[p] ?? p))
    .filter(Boolean)
}

/** Whether two regions can be one: the same, or one a single word written short or with letters dropped ("lincs", "massachusets") */
function sameRegion(a: string, b: string): boolean {
  if (a === b) return true
  const [short, long] = a.length <= b.length ? [a, b] : [b, a]
  if (short.length < 3 || short[0] !== long[0] || a.includes(' ') || b.includes(' ')) return false
  let i = 0
  for (const ch of long) if (ch === short[i]) i++
  return i === short.length
}

/**
 * Whether two names with the same `placeKey` can be one town, from the `regionsOf` each. Towns of one name
 * are told apart by the region each name ends in. A county on the way there does not count, being the part
 * most often misspelled or left out.
 */
export function sameTown(a: readonly string[], b: readonly string[]): boolean {
  const [ra, rb] = [a.at(-1), b.at(-1)]
  if (!ra || !rb) return false
  if (sameRegion(ra, rb)) return true
  // Two states are two towns, even where a county in one is named after the other ("Dover, Delaware, Ohio")
  if (STATES.has(ra) && STATES.has(rb)) return false
  // One name may stop a level short of the other: "Springfield, Sangamon" and "Springfield, Sangamon, Illinois"
  return a.includes(rb) || b.includes(ra)
}

/**
 * Places written too briefly to say where they are ("Odessa"), each with the
 * fuller place in the same tree that it means ("Odessa, Ector, Texas, USA"), by
 * place id. A lookup service given the bare name answers with the best-known
 * town of that name anywhere, so the tree's own context is asked first.
 *
 * The fuller place must be one where the same people have events, or failing
 * that their parents, spouses, children, brothers or sisters. A name the tree
 * merely holds elsewhere is not enough: a bare "Paris" for one ancestor is not
 * the Paris, Texas of an unrelated branch. When that context points at two
 * different towns, nothing is chosen.
 */
export function placesByContext(t: Pick<TreeData, 'places' | 'events' | 'people' | 'families'>): Map<number, number> {
  const out = new Map<number, number>()
  const head = (pl: Place) => comparableParts(pl.name)[0]
  // A town and the county named after it are different places, though comparing drops the word
  const isRegion = (pl: Place) => /\b(county|co|parish|district|township|twp)\.?$/i.test(pl.parts[0] ?? '')
  const brief = Object.values(t.places).filter((pl) => pl.name.trim() && !pl.country)
  if (!brief.length) return out
  // Fuller places by their first part, the only ones a brief name can mean
  const fuller = new Map<string, Place[]>()
  for (const pl of Object.values(t.places)) if (pl.country && pl.parts.length > 1) fuller.set(head(pl), [...(fuller.get(head(pl)) ?? []), pl])

  const peopleAt = new Map<number, Set<number>>()
  for (const e of Object.values(t.events)) {
    if (!e.placeId) continue
    const fam = e.ownerType === 'family' ? t.families[e.ownerId] : undefined
    const owners = e.ownerType === 'person' ? [e.ownerId] : [fam?.fatherId, fam?.motherId]
    const at = peopleAt.get(e.placeId) ?? new Set<number>()
    for (const id of owners) if (id) at.add(id)
    peopleAt.set(e.placeId, at)
  }
  const family = (ids: Iterable<number>) => {
    const near = new Set<number>()
    for (const id of ids) {
      const p = t.people[id]
      for (const fid of [...(p?.parentFamilyIds ?? []), ...(p?.spouseFamilyIds ?? [])]) {
        const fam = t.families[fid]
        for (const rel of [fam?.fatherId, fam?.motherId, ...(fam?.childIds ?? [])]) if (rel) near.add(rel)
      }
    }
    return near
  }

  for (const pl of brief) {
    const candidates = (fuller.get(head(pl)) ?? []).filter((c) => c.parts.length > pl.parts.length && isRegion(c) === isRegion(pl) && sameLocality(pl.name, c.name))
    if (!candidates.length) continue
    const own = peopleAt.get(pl.id) ?? new Set<number>()
    for (const group of [own, family(own)]) {
      const used = candidates.filter((c) => [...(peopleAt.get(c.id) ?? [])].some((id) => group.has(id)))
      if (!used.length) continue
      // One town under several spellings is still one town. Two different towns is a tie nobody here can break.
      if (used.every((c) => sameLocality(c.name, used[0].name))) {
        const uses = (c: Place) => peopleAt.get(c.id)?.size ?? 0
        out.set(pl.id, used.reduce((best, c) => (uses(c) > uses(best) ? c : best)).id)
      }
      break
    }
  }
  return out
}

/** Cleaned query for geocoding: expands abbreviations and drops trailing junk. */
export function geocodeQuery(name: string): string {
  const expand: Record<string, string> = {
    ont: 'Ontario',
    que: 'Quebec',
    pq: 'Quebec',
    can: 'Canada',
    nfld: 'Newfoundland',
    sask: 'Saskatchewan',
    alta: 'Alberta',
    man: 'Manitoba',
  }
  return splitPlace(name)
    .map((p) => expand[p.toLowerCase().replace(/\.$/, '')] ?? p)
    .map((p) => p.replace(/\b(District|Twp|Township)\b/gi, '').trim())
    .filter(Boolean)
    .join(', ')
}

/** A place as an importer first makes it, with all that is worked out from its name */
export const makePlace = (id: number, name: string): Place => ({ id, name, parts: splitPlace(name), country: inferCountry(name), key: placeKey(name) })

/** Both at zero means none were given */
export const validCoords = (lat: number, lng: number) => (lat !== 0 || lng !== 0) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180

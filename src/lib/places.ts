// Place-name helpers: country inference and spelling-variant grouping.

const US_STATES = [
  'alabama', 'alaska', 'arizona', 'arkansas', 'california', 'colorado', 'connecticut', 'delaware', 'florida',
  'georgia', 'hawaii', 'idaho', 'illinois', 'indiana', 'iowa', 'kansas', 'kentucky', 'louisiana', 'maine',
  'maryland', 'massachusetts', 'michigan', 'minnesota', 'mississippi', 'missouri', 'montana', 'nebraska',
  'nevada', 'new hampshire', 'new jersey', 'new mexico', 'new york', 'north carolina', 'north dakota', 'ohio',
  'oklahoma', 'oregon', 'pennsylvania', 'rhode island', 'south carolina', 'south dakota', 'tennessee', 'texas',
  'utah', 'vermont', 'virginia', 'washington', 'west virginia', 'wisconsin', 'wyoming', 'district of columbia',
]
const US_LONG_ABBR = ['neb', 'nebr', 'okla', 'mich', 'wis', 'wisc', 'minn', 'ill', 'ind', 'penn', 'penna', 'mass', 'conn', 'tex', 'kan', 'kans', 'colo', 'calif', 'cal', 'ariz', 'ore', 'wash', 'tenn', 'miss', 'ala', 'ark', 'fla', 'nev', 'wyo', 'mont', 'dak']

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
const CA_ABBR = ['ont', 'on', 'qc', 'que', 'pq', 'ns', 'nb', 'mb', 'man', 'bc', 'pei', 'pe', 'sk', 'sask', 'ab', 'alta', 'nl', 'nfld']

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
      if (CA_ABBR.includes(p)) return 'Canada'
      if (US_ABBR.includes(p) && parts.length > 1) return 'United States'
      if (US_LONG_ABBR.includes(p) && parts.length > 1) return 'United States'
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

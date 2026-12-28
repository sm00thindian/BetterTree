import type { Citation, Person, TreeData } from './model'
import { parseDetailPairs } from './text'
import { lineParents } from './tree'

// Cultural heritage as the tree records it. Nothing here guesses a person's
// identity from a name, a place or DNA: a group comes from a fact someone
// entered, or (shown apart, and only when the viewer asks) from being named in
// a record that only lists members of a nation.

/** Fact names, built-in or custom, whose value is a cultural group */
const GROUP_FACT = /^(ethnicity|ethnic (origin|group)|tribe|tribal (affiliation|enrollment|enrolment|membership)|band|first nation|nation|indigenous nation|cultural (group|identity|heritage)|heritage|origin)$/i
/** Facts shown as recorded but never counted: a clerk's label or a fraction, not a group */
const OTHER_FACT = /^(race|colou?r|nationality|clan|degree of (indian )?blood|blood( quantum| degree)?|indian blood)$/i
const EMPTY = /^(none|unknown|n\/?a|-|\?)$/i

export interface RecordedFact {
  /** The fact or field name as the tree spells it, e.g. "Tribe" */
  label: string
  value: string
  /** Counted as a cultural group (Ethnicity, Tribe, …) rather than only shown */
  group: boolean
}

const clean = (s: string) => s.replace(/\s+/g, ' ').trim()

/** Heritage facts on a person: dedicated facts (custom ones included) and "Label: value" text in any fact's description. */
export function recordedHeritage(t: TreeData, p: Person): RecordedFact[] {
  const out: RecordedFact[] = []
  const seen = new Set<string>()
  const add = (label: string, raw: string) => {
    const value = clean(raw)
    const group = GROUP_FACT.test(label)
    if (!value || EMPTY.test(value) || (!group && !OTHER_FACT.test(label))) return
    const k = `${label}|${value}`.toLowerCase()
    if (seen.has(k)) return
    seen.add(k)
    out.push({ label, value, group })
  }
  for (const id of p.eventIds) {
    const e = t.events[id]
    if (!e) continue
    const pairs = Object.entries(parseDetailPairs(e.details)).filter(([k]) => GROUP_FACT.test(k) || OTHER_FACT.test(k))
    for (const [k, v] of pairs) add(k, v)
    // A "Tribe" fact's description is its value, unless it is already written as "Tribe: …"
    if (!pairs.length) add(clean(e.type), e.details)
  }
  return out
}

/** The cultural groups recorded for a person, spelled as first written. */
export function personGroups(t: TreeData, p: Person): string[] {
  const out = new Map<string, string>()
  for (const f of recordedHeritage(t, p)) if (f.group && !out.has(f.value.toLowerCase())) out.set(f.value.toLowerCase(), f.value)
  return [...out.values()]
}

// Record collections that list only members of Indigenous nations: census and
// annuity rolls, treaty schedules, enrollment and scrip records.
const INDIGENOUS_RECORD =
  /\b(indian (census(es)?|rolls?|agency|agencies|affairs|schools?|claims?|annuit(y|ies)|tribes?|reservations?|reserves?|bands?)|native american|first nations?|aboriginal|half[- ]?breeds?|mixed[- ]?bloods?|m[ée]tis|dawes|durant roll|guion miller|baker roll|eastern cherokee|treaty with the|annuity (pay ?)?rolls?|band (lists?|membership)|tribal (rolls?|census|enrollment)|bureau of indian)\b/i
// Nations as records name them, across the United States and Canada. The
// record's own word is kept: "Chippewa" stays "Chippewa". The list exists
// because a nation's name cannot be told from a place or a surname by its shape.
const NATION_NAMES = [
  // Great Lakes, St. Lawrence and the Northeast
  'chippewa|ojibwa|ojibwe|ojibway|anishinaabe|anishinabe|saulteaux|mississauga|ottawa|odawa|potawatomi|pottawatomie|pottawatomi|menominee|menomini',
  'ho-chunk|winnebago|sac|sauk|fox|meskwaki|mesquakie|kickapoo|miami|illini|peoria|kaskaskia|piankashaw|wea|mascouten|shawnee|delaware|lenape|munsee',
  'mahican|mohican|stockbridge|wyandot|wyandotte|wendat|huron|petun|erie|susquehannock|iroquois|haudenosaunee|mohawk|oneida|onondaga|cayuga|seneca|tuscarora',
  "algonquin|algonkin|nipissing|atikamekw|attikamek|abenaki|penobscot|passamaquoddy|maliseet|malecite|mi'kmaq|mikmaq|micmac|innu|montagnais|naskapi|cree|oji-cree|inuit|metis|beothuk",
  'mohegan|pequot|narragansett|wampanoag|nipmuc|shinnecock|montaukett|unkechaug|schaghticoke|nanticoke|powhatan|pamunkey|mattaponi|chickahominy|monacan|nottoway|meherrin|saponi|tutelo|lumbee|catawba|waccamaw|coharie',
  // Southeast
  'cherokee|creek|muscogee|muskogee|choctaw|chickasaw|seminole|miccosukee|yuchi|euchee|natchez|coushatta|koasati|houma|chitimacha|tunica|biloxi|apalachee|timucua|yamasee',
  // Plains
  'sioux|dakota|lakota|nakota|santee|yankton|yanktonai|sisseton|wahpeton|oglala|brule|hunkpapa|mdewakanton|assiniboine|stoney|gros ventre|mandan|hidatsa|arikara|crow|cheyenne|arapaho',
  "pawnee|omaha|ponca|otoe|missouria|kaw|ioway|osage|quapaw|kiowa|comanche|wichita|caddo|tonkawa|blackfeet|blackfoot|siksika|piikani|kainai|sarcee|tsuut'ina",
  // Southwest, Great Basin, Plateau and California
  "apache|lipan|mescalero|jicarilla|chiricahua|navajo|hopi|zuni|pueblo|tewa|tiwa|keres|acoma|pima|papago|tohono o'odham|akimel o'odham|maricopa|yavapai|hualapai|havasupai|mojave|mohave|quechan|cocopah|yaqui",
  'ute|paiute|shoshone|shoshoni|bannock|goshute|washoe|nez perce|yakama|yakima|umatilla|cayuse|walla walla|flathead|salish|kalispel|spokane|colville|okanagan|okanogan|kootenai|kootenay|ktunaxa|klamath|modoc',
  'yurok|hupa|karuk|pomo|miwok|maidu|wintu|yokuts|chumash|luiseno|cahuilla|kumeyaay|diegueno|tongva|ohlone',
  // Northwest Coast, the North and Alaska
  "chinook|clatsop|tillamook|siletz|makah|quinault|quileute|lummi|puyallup|nisqually|muckleshoot|snohomish|suquamish|tulalip|swinomish|skagit|duwamish|s'klallam|clallam|tlingit|haida|tsimshian|nisga'a|gitxsan|haisla|heiltsuk",
  "nuu-chah-nulth|nootka|kwakiutl|kwakwaka'wakw|squamish|musqueam|secwepemc|shuswap|carrier|dakelh|tahltan|gwich'in|dene|chipewyan|aleut|unangan|yup'ik|yupik|inupiat|inupiaq|athabaskan|athabascan|alutiiq|eskimo|inuvialuit",
]
  .join('|')
  .split('|')
/**
 * Names that are also a city, a state or an everyday word. In running text
 * they count only with wording that cannot mean the place: "an Omaha woman"
 * lives in Omaha, "an Omaha Indian" or "of the Omaha tribe" does not.
 */
const PLACE_LIKE = new Set(
  'ottawa|miami|erie|peoria|delaware|oneida|onondaga|cayuga|omaha|dakota|cheyenne|wichita|shawnee|pawnee|seminole|muskogee|creek|crow|fox|sac|sauk|stoney|carrier|pueblo|flathead|spokane|yakima|umatilla|walla walla|colville|klamath|modoc|tillamook|siletz|puyallup|snohomish|skagit|tulalip|clallam|pima|maricopa|mohave|mojave|washoe|santee|yankton|sisseton|wahpeton|biloxi|natchez|houma|mandan|chinook|squamish|shuswap|okanagan|okanogan|kootenai|kootenay|nipissing|mississauga|menominee|brule|apalachee'.split(
    '|',
  ),
)
const alternation = (names: string[]) => [...names].sort((a, b) => b.length - a.length).join('|')
const ANY_NATION = alternation(NATION_NAMES)
const PLAIN_NATION = alternation(NATION_NAMES.filter((n) => !PLACE_LIKE.has(n)))
/** Run on folded text (see `fold`) */
const NATIONS = new RegExp(`\\b(${ANY_NATION})s?\\b`, 'g')
const IS_NATION = new RegExp(`^(${ANY_NATION})s?$`)

export const NATION_NOT_NAMED = 'Indigenous, nation not named'

// Names records use for one and the same nation. A person is not counted under two of them.
const SAME_NATION = [
  ['chippewa', 'ojibwa', 'ojibwe', 'ojibway', 'saulteaux'],
  ['ottawa', 'odawa'],
  ['huron', 'wendat', 'wyandot', 'wyandotte'],
  ['iroquois', 'haudenosaunee'],
  ['micmac', "mi'kmaq", 'mikmaq'],
  ['maliseet', 'malecite'],
  ['montagnais', 'innu'],
  ['creek', 'muscogee', 'muskogee'],
  ['winnebago', 'ho-chunk'],
  ['sac', 'sauk'],
  ['fox', 'meskwaki', 'mesquakie'],
  ['delaware', 'lenape'],
  ['mahican', 'mohican'],
  ['blackfeet', 'blackfoot', 'siksika'],
  ['potawatomi', 'pottawatomie', 'pottawatomi'],
  ['menominee', 'menomini'],
  ['algonquin', 'algonkin'],
  ['atikamekw', 'attikamek'],
  ['yakama', 'yakima'],
  ['mojave', 'mohave'],
  ['kootenai', 'kootenay', 'ktunaxa'],
  ['okanagan', 'okanogan'],
  ['shuswap', 'secwepemc'],
  ['nootka', 'nuu-chah-nulth'],
  ['kwakiutl', "kwakwaka'wakw"],
  ["yup'ik", 'yupik'],
  ['inupiat', 'inupiaq'],
  ['athabaskan', 'athabascan'],
]

/** Lower case, without accents and with plain apostrophes, the same length as the text it came from so positions carry over. */
const fold = (s: string) =>
  s
    .replace(/[\u00C0-\u024F]/g, (c) => c.normalize('NFD')[0])
    .replace(/[\u2018\u2019]/g, "'")
    .toLowerCase()

const groupKey = (name: string) => {
  const folded = fold(name.normalize('NFC'))
  return SAME_NATION.find((set) => set.includes(folded))?.[0] ?? folded
}

/** "nez perce" → "Nez Perce", "ho-chunk" → "Ho-Chunk", "mi'kmaq" → "Mi'kmaq" */
const titleCase = (words: string) => words.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_, gap: string, letter: string) => gap + letter.toUpperCase())

const PLACE_BEFORE = /\b(north|south|east|west|new|fort|lake|port|mount|upper|lower)\s+$/
const PLACE_AFTER = /^s?\s+(creek|river|lake|county|city|territory|township|falls|valley|district|springs|rapids|bay|island|mountains?|hills)\b/

/** The nations a title or a fact's value names, as written, leaving out names that are part of a place: "Cheyenne River", "Lake Huron", "Crow Creek". */
function nationsIn(text: string): string[] {
  const nfc = text.normalize('NFC')
  const folded = fold(nfc)
  const names = new Map<string, string>()
  for (const m of folded.matchAll(NATIONS)) {
    const before = folded.slice(0, m.index)
    if (PLACE_BEFORE.test(before) || PLACE_AFTER.test(folded.slice(m.index + m[1].length))) continue
    // "Sugar Creek" is a stream; "the Creek", "Muscogee (Creek)" are the nation
    if (m[1] === 'creek' && /[a-z]\s+$/.test(before) && !/\b(the|of|and|or|with|by|for)\s+$/.test(before)) continue
    const name = titleCase(nfc.slice(m.index, m.index + m[1].length))
    names.set(name.toLowerCase(), name)
  }
  return [...names.values()]
}

/** For a source title: undefined if it is not an Indigenous record, else the nations it names (possibly none). */
export function indigenousRecordNations(title: string): string[] | undefined {
  return INDIGENOUS_RECORD.test(title) ? nationsIn(title) : undefined
}

// What a record's own words call the person it is about. Parish registers and
// their indexes write it after the name ("Catherine Annennontak huronne"),
// biographies say "of Scottish descent", and transcribed census and passenger
// records carry it as a field ("Racial or Tribal Origin: Scotch"). The group is
// whatever the record says, for any people: nothing here is a list of
// ethnicities, apart from the nation names above, which need one.

/** A group a record's wording gives someone */
interface Said {
  group: string
  /** An Indigenous nation, or Indigenous with no nation named */
  indigenous: boolean
}
const nation = (name: string): Said => ({ group: titleCase(name), indigenous: true })
const UNNAMED: Said = { group: NATION_NOT_NAMED, indigenous: true }

/** French feminine forms, which are never a place or a surname */
const FRENCH_NATIONS: Record<string, string> = {
  huronne: 'Huron',
  algonquine: 'Algonquin',
  abenaquise: 'Abenaki',
  abenakise: 'Abenaki',
  montagnaise: 'Montagnais',
  iroquoise: 'Iroquois',
  outaouaise: 'Ottawa',
  micmaque: 'Micmac',
  nepissingue: 'Nipissing',
  sauteuse: 'Saulteaux',
  agniere: 'Mohawk',
  metisse: 'Metis',
}
/** French words for peoples, as written after "de nation": "anglaise de nation" */
const FRENCH_PEOPLES: Record<string, string> = {
  anglais: 'English',
  irlandais: 'Irish',
  ecossais: 'Scottish',
  allemand: 'German',
  hollandais: 'Dutch',
  flamand: 'Flemish',
  suisse: 'Swiss',
  espagnol: 'Spanish',
  portugais: 'Portuguese',
  italien: 'Italian',
  francais: 'French',
  basque: 'Basque',
  breton: 'Breton',
  acadien: 'Acadian',
  juif: 'Jewish',
  juive: 'Jewish',
}
const UNNAMED_WORDS = /^(sauvage|sauvagesse|amerindien|amerindienne|panis|panise|indien|indienne|indigena|india|indio|native american|american indian|north american indian|first nations?|aboriginal|indigenous)$/
/** Not a people: a value that says nothing, a race label (never counted, as with Race facts), a faith, or a boast */
const NOT_A_GROUP =
  /^(unknown|inconnue?|none|not (stated|given|known)|n\/?a|white|black|colou?red|negro|mulatto|caucasian|royal|noble|mayflower|loyalist|pilgrim|puritan|quaker|catholic|protestant|christian|lutheran|anglican|presbyterian|methodist|baptist|direct|lineal|mixed|foreign|native|good|old|the same)$/

/** What a word a record uses for a people means: a nation, a people by its French name, or the word as written. */
function people(raw: string, original = raw): Said | undefined {
  // "of the Cherokee", "of part Irish": the same length is cut from both, since folding keeps positions
  const lead = /^(?:(?:the|an?|pure|full|part|partly|half|mixed) )*/.exec(raw)![0].length
  const word = raw.slice(lead).trim()
  const written = original.slice(lead).trim()
  if (!word || NOT_A_GROUP.test(word)) return undefined
  if (UNNAMED_WORDS.test(word)) return UNNAMED
  const french = FRENCH_NATIONS[word.replace(/s$/, '')]
  if (french) return nation(french)
  if (IS_NATION.test(word)) return nation(written.replace(/s$/i, ''))
  return { group: FRENCH_PEOPLES[word] ?? FRENCH_PEOPLES[word.replace(/(e|es|ne|nes|s)$/, '')] ?? titleCase(written), indigenous: false }
}

const TRIBE_FIELD = 'tribe|tribal (?:affiliation|enrollment|enrolment|membership)|first nation|indigenous nation'
const FIELD = `${TRIBE_FIELD}|ethnicity|ethnic (?:origin|group)|race or people|racial or tribal origin|racial origin|cultural group`
const IS_TRIBE_FIELD = new RegExp(`^(${TRIBE_FIELD})$`)

interface Wording {
  /** Run on folded text; capture groups carry positions (flag `d`) */
  re: RegExp
  read: (m: RegExpMatchArray, original: (group: number) => string) => Said | undefined
  /** A labelled field, as in a transcribed census line, rather than a phrase */
  field?: boolean
}
const WORDINGS: Wording[] = [
  // "Catherine Annennontak huronne", "Marie Leblanc, acadienne"
  { re: new RegExp(`\\b(${Object.keys(FRENCH_NATIONS).join('|')})s?\\b`, 'dg'), read: (m) => nation(FRENCH_NATIONS[m[1]]) },
  { re: /\b(sauvagesse|amerindienne|panise?)s?\b/dg, read: () => UNNAMED },
  { re: /\bacadiennes?\b/dg, read: () => ({ group: 'Acadian', indigenous: false }) },
  { re: /\b(native american|american indian|indigenous|first nations|aboriginal) (woman|man|girl|boy|descent|ancestry|heritage)\b/dg, read: () => UNNAMED },
  // "a Huron woman", "Cherokee by birth": only for names that are not also a place
  { re: new RegExp(`\\b(${PLAIN_NATION})s? (woman|man|girl|boy|chief|descent|ancestry|heritage|by birth)\\b`, 'dg'), read: (_, o) => nation(o(1)) },
  // "an Omaha Indian", "Creek by blood", "of the Miami tribe", "a member of the Fox nation"
  { re: new RegExp(`\\b(${ANY_NATION})s? (indian|by blood)\\b`, 'dg'), read: (_, o) => nation(o(1)) },
  { re: new RegExp(`\\b(?:(?:member|citizen) )?of the (${ANY_NATION})s? (?:nation|tribe|band|people)\\b`, 'dg'), read: (_, o) => nation(o(1)) },
  { re: new RegExp(`\\b(?:full|half|mixed)[- ]?(?:blood(?:ed)?|breed) (${ANY_NATION})s?\\b`, 'dg'), read: (_, o) => nation(o(1)) },
  { re: new RegExp(`\\benrolled (?:as (?:an? )?)?(${ANY_NATION})s?\\b`, 'dg'), read: (_, o) => nation(o(1)) },
  // "Mary was part Cherokee", "1/4 Chippewa": the nation is read, never the fraction
  { re: new RegExp(`(?:\\b(?:part|half|quarter)|\\d+/\\d+) (${ANY_NATION})\\b`, 'dg'), read: (_, o) => nation(o(1)) },
  // "Pimegizhigokwe, an Ojibwa, …": the noun on its own, so nothing like "a Huron County farmer"
  { re: new RegExp(`\\ban? (${PLAIN_NATION})(?=\\s*(?:[,.;()]|$))`, 'dg'), read: (_, o) => nation(o(1)) },
  // "de nation huronne", "de la nation des Hurons", "india de nación apache", "anglaise de nation"
  { re: /\bde (?:la )?na[tc]ion (?:des |de los |de las )?([a-z'-]+)/dg, read: (m, o) => people(m[1], o(1)) },
  { re: /\b([a-z'-]+) de na[tc]ion\b(?! (?:des |de los |de las )?[a-z])/dg, read: (m, o) => people(m[1], o(1)) },
  // "of Scottish descent", "of Huguenot extraction". The people must be capitalised, which rules out "of noble descent".
  { re: /\bof ((?:(?:the|an?|pure|full|part|partly|half|mixed) )*[a-z'-]+(?:[ -][a-z'-]+)?) (?:descent|ancestry|extraction|heritage|parentage|stock)\b/dg, read: (m, o) => (/(^| )\p{Lu}[^ ]*( [^ ]+)?$/u.test(o(1)) ? people(m[1], o(1)) : undefined) },
  // "Tribe: Chippewa", "Racial or Tribal Origin: Scotch", "Race or People: Hebrew". Not when another label follows with nothing between, since then the value has no clear end.
  {
    re: new RegExp(`\\b(${FIELD})\\s*[:=]\\s*([a-z'-]+(?: [a-z'-]+){0,3})\\b(?!(?: [a-z'-]+){0,3}\\s*[:=])`, 'dg'),
    field: true,
    read: (m, o) => {
      const said = people(m[2], o(2))
      // Whatever a tribe field holds is a nation, listed above or not
      return said && IS_TRIBE_FIELD.test(m[1]) ? { ...said, indigenous: true } : said
    },
  },
]

/** How far back from a description the person's name may be, in words */
const NAME_WINDOW = 6
/** Words that may stand between a name and what it is called: "Mary Lee was a Chippewa woman", "Marie dite la huronne", "Ana, india de nación apache" */
const LINKING = /^(a|an|the|was|is|as|un|une|le|la|de|du|des|dit|dite|nee|est|etait|es|era|called|listed|recorded|described|enrolled|being|also|known|indi[oa]|indienne?|sauvage|sauvagesse)$/

interface Description extends Said {
  /** The record's own word or phrase */
  word: string
  start: number
  end: number
  /** The words just before it, nearest last */
  before: string[]
  /** For a labelled field, the words of the nearest "Name:" field above it */
  named?: string[]
}

const wordsOf = (folded: string) => folded.match(/[a-z]+/g) ?? []

/** The places in a record's text that say what people someone belongs to. */
function descriptionsIn(text: string): Description[] {
  const nfc = text.normalize('NFC')
  const folded = fold(nfc)
  const found: Description[] = []
  for (const { re, read, field } of WORDINGS) {
    // `exec` from the start, not `matchAll`, which copies each of these large patterns for every text it reads
    re.lastIndex = 0
    for (let m = re.exec(folded); m; m = re.exec(folded)) {
      if (!m[0]) re.lastIndex++
      const said = read(m, (g) => {
        const [from, to] = m.indices?.[g] ?? [0, 0]
        return nfc.slice(from, to)
      })
      if (!said) continue
      let lead = folded.slice(0, m.index)
      let named: string[] | undefined
      if (field) {
        named = wordsOf([...lead.matchAll(/(?:^|[;\n,.])\s*(?:full )?name\s*[:=]([^;:=\n]*)/g)].at(-1)?.[1] ?? '')
        // A name counts as "just before" only within the field's own stretch: in "Spouse: John Lee; Tribe: Chippewa" the tribe is not John's
        lead = lead.slice(Math.max(...[';', ':', '=', '\n'].map((c) => lead.lastIndexOf(c))) + 1)
      }
      found.push({ ...said, word: nfc.slice(m.index, m.index + m[0].length).replace(/\s+/g, ' '), start: m.index, end: m.index + m[0].length, before: wordsOf(lead).slice(-NAME_WINDOW), named })
    }
  }
  // Where two readings share words, the longer one stands: "of Cherokee descent", not also "Cherokee descent"
  const kept: Description[] = []
  for (const d of found.toSorted((a, b) => b.end - b.start - (a.end - a.start))) if (!kept.some((k) => k.start < d.end && d.start < k.end)) kept.push(d)
  return kept.sort((a, b) => a.start - b.start)
}

const NAME_PARTICLE = /^(dit|dite|des|von|van|der|den|the|and|nee)$/
const nameWords = (...names: string[]) => wordsOf(fold(names.join(' ').normalize('NFC')))
const distinctive = (words: string[]) => words.filter((w) => w.length >= 3 && !NAME_PARTICLE.test(w))

/**
 * What the text of a record calls this person. A description counts only when
 * it follows their own given name with nothing between but the rest of their
 * name and linking words, so a marriage record that calls the bride "huronne"
 * says nothing about the groom it is also cited for, and "killed by Sioux
 * Indians" says nothing about anyone. A surname alone is shared with a spouse
 * or a parent in the same entry, so it counts only for someone with no given name.
 */
export function describedAs(text: string, p: Person): { word: string; group: string; indigenous: boolean }[] {
  return saidOf(descriptionsIn(text), p)
}

// What a citation says does not depend on who it is cited for, and one record is often cited for a whole
// household, so it is read once. Kept by the citation itself, so a tree that is replaced takes its readings with it.
const CITED = new WeakMap<Citation, Description[]>()
/** The descriptions in a citation: in what it says of the record, and in what the owner copied out of it. Their own comments are not the record. */
function citedDescriptions(c: Citation): Description[] {
  let found = CITED.get(c)
  if (!found) {
    found = [c.page, c.text].flatMap((text) => (text ? descriptionsIn(text) : []))
    CITED.set(c, found)
  }
  return found
}

function saidOf(found: Description[], p: Person): { word: string; group: string; indigenous: boolean }[] {
  if (!found.length) return []
  const all = new Set(nameWords(p.given, p.surname, p.nickname, ...p.altNames, ...(p.privateNames ?? [])))
  const surname = new Set(nameWords(p.surname))
  const given = distinctive([...all]).filter((w) => !surname.has(w))
  const own = new Set(given.length ? given : distinctive([...surname]))
  const follows = (before: string[]) => {
    for (const w of before.toReversed()) {
      if (own.has(w)) return true
      if (!all.has(w) && !LINKING.test(w)) return false
    }
    return false
  }
  return found.filter((d) => follows(d.before) || d.named?.some((w) => own.has(w))).map(({ word, group, indigenous }) => ({ word, group, indigenous }))
}

export interface RecordEvidence {
  /** Indigenous record collections the person is cited in */
  sourceIds: number[]
  /** Records that describe the person in their own words, such as "huronne" or "of Scottish descent" */
  described: { sourceId: number; word: string }[]
  /** The groups the records give, as they write them. NATION_NOT_NAMED when they say Indigenous and no more. */
  groups: string[]
  /** Any of it says the person is Indigenous */
  indigenous: boolean
}

/**
 * What records say of a person: the Indigenous record collections they are
 * cited in (by source title), and any record whose text says what people they
 * belong to (by citation detail). Read from their own citations and their own events'.
 */
export function personRecordEvidence(t: TreeData, p: Person, nationsOf = (sourceId: number) => (t.sources[sourceId] ? indigenousRecordNations(t.sources[sourceId].name) : undefined)): RecordEvidence | undefined {
  const sources = new Set<number>()
  const described = new Map<string, { sourceId: number; word: string }>()
  // By group, so "Chippewa" in a title and "Ojibwe" in the text count once. The title's word is kept.
  const titled = new Map<string, string>()
  const worded = new Map<string, string>()
  const other = new Map<string, string>()
  let indigenous = false
  for (const cid of [...p.citationIds, ...p.eventIds.flatMap((e) => t.events[e]?.citationIds ?? [])]) {
    const c = t.citations[cid]
    if (!c) continue
    const nations = nationsOf(c.sourceId)
    if (nations) {
      sources.add(c.sourceId)
      indigenous = true
      for (const n of nations) if (!titled.has(groupKey(n))) titled.set(groupKey(n), n)
    }
    for (const d of saidOf(citedDescriptions(c), p)) {
      described.set(`${c.sourceId}|${d.word.toLowerCase()}`, { sourceId: c.sourceId, word: d.word })
      if (d.indigenous) indigenous = true
      if (d.group === NATION_NOT_NAMED) continue
      const into = d.indigenous ? worded : other
      if (!into.has(groupKey(d.group))) into.set(groupKey(d.group), d.group)
    }
  }
  if (!sources.size && !described.size) return undefined
  const nations = [...new Map([...worded, ...titled]).values()]
  // One record naming the nation settles it for the others that only say Indigenous
  const groups = [...(nations.length ? nations : indigenous ? [NATION_NOT_NAMED] : []), ...[...other].filter(([key]) => !titled.has(key) && !worded.has(key)).map(([, name]) => name)]
  return { sourceIds: [...sources], described: [...described.values()], groups, indigenous }
}

/** Why records count a person, in sentences: "Named in …", "Described as “huronne” in …". */
export function evidenceText(t: TreeData, ev: RecordEvidence): string[] {
  const title = (id: number) => t.sources[id]?.name
  const out: string[] = []
  const named = ev.sourceIds.map(title).filter(Boolean)
  if (named.length) out.push(`Named in ${named.join('; ')}`)
  // The record's wording, as first written, with every record that uses it
  const byWord = new Map<string, { word: string; titles: Set<string> }>()
  for (const d of ev.described) {
    const entry = byWord.get(d.word.toLowerCase()) ?? { word: d.word, titles: new Set() }
    const name = title(d.sourceId)
    if (name) entry.titles.add(name)
    byWord.set(d.word.toLowerCase(), entry)
  }
  for (const { word, titles } of byWord.values()) out.push(`Described as “${word}” in ${titles.size ? [...titles].join('; ') : 'a record'}`)
  return out
}

/** Everyone cited in a record of an Indigenous nation, by person id. */
export function recordEvidence(t: TreeData): Map<number, RecordEvidence> {
  const bySource = new Map<number, string[] | undefined>()
  const nationsOf = (sourceId: number) => {
    if (!bySource.has(sourceId)) bySource.set(sourceId, t.sources[sourceId] ? indigenousRecordNations(t.sources[sourceId].name) : undefined)
    return bySource.get(sourceId)
  }
  const out = new Map<number, RecordEvidence>()
  for (const p of Object.values(t.people)) {
    const ev = personRecordEvidence(t, p, nationsOf)
    if (ev) out.set(p.id, ev)
  }
  return out
}

/** What a person contributes to a line: one or more names, and whether they come from records rather than a recorded fact. */
export interface Origin {
  names: string[]
  fromRecords?: boolean
}

export interface Share {
  name: string
  value: number
  fromRecords?: boolean
  /** The remainder no one on the line accounts for */
  unknown?: boolean
  /** Ancestors whose origin produced this share */
  people: number[]
}

/**
 * Split `rootId`'s ancestry into shares, weighting each line ½ per generation.
 * Each line is credited to its most distant ancestor with an origin; past them,
 * the nearest origin below on the same line stands in. With `inheritRoot`,
 * the root's own origin stands in for lines with nothing recorded.
 */
export function lineShares(t: TreeData, rootId: number, own: (p: Person) => Origin | undefined, opts: { inheritRoot: boolean; unknown: string }): Share[] {
  type Held = { origin: Origin; by: number }
  const weights = new Map<string, { share: Share; w: number; people: Set<number> }>()
  let unknown = 0
  const credit = (held: Held | undefined, w: number) => {
    if (!held) return void (unknown += w)
    const part = w / held.origin.names.length
    for (const name of held.origin.names) {
      const k = `${held.origin.fromRecords ? 'r' : 'g'}|${name}`
      const entry = weights.get(k) ?? { share: { name, value: 0, fromRecords: held.origin.fromRecords || undefined, people: [] }, w: 0, people: new Set() }
      entry.w += part
      entry.people.add(held.by)
      weights.set(k, entry)
    }
  }
  const originOf = (p: Person): Held | undefined => {
    const o = own(p)
    return o?.names.length ? { origin: o, by: p.id } : undefined
  }
  const walk = (pid: number, gen: number, seen: Set<number>, inherited: Held | undefined) => {
    const p = t.people[pid]
    const w = 1 / 2 ** gen
    if (!p || seen.has(pid) || gen > 40) return credit(inherited, w)
    const held = originOf(p) ?? inherited
    const next = new Set(seen).add(pid)
    const line = lineParents(t, pid)
    for (const par of [line.father, line.mother]) {
      if (par) walk(par.id, gen + 1, next, held)
      else credit(held, w / 2)
    }
  }
  const root = t.people[rootId]
  if (!root) return []
  const rootHeld = opts.inheritRoot ? originOf(root) : undefined
  const line = lineParents(t, rootId)
  for (const par of [line.father, line.mother]) {
    if (par) walk(par.id, 1, new Set([rootId]), rootHeld)
    else credit(undefined, 0.5)
  }
  // One decimal, except for a share too small to show at one: a line many generations back keeps three, so it is not shown as nothing
  const pct = (w: number) => Math.round(w * 1000) / 10 || Math.round(w * 100000) / 1000
  const out: Share[] = [...weights.values()].map((e) => ({ ...e.share, value: pct(e.w), people: [...e.people] }))
  out.sort((a, b) => b.value - a.value || Number(!!a.fromRecords) - Number(!!b.fromRecords))
  if (unknown > 0.0005) out.push({ name: opts.unknown, value: pct(unknown), unknown: true, people: [] })
  return out
}

/**
 * Cultural groups across `rootId`'s ancestry. Only recorded groups count,
 * unless `withRecords` is set: then ancestors with no recorded group but named
 * in Indigenous records count too, marked `fromRecords`. The root's own group
 * is never pushed up onto their ancestors.
 */
export function groupShares(t: TreeData, rootId: number, opts: { hidden?: (p: Person) => boolean; withRecords?: boolean; evidence?: Map<number, RecordEvidence> } = {}) {
  const evidence = opts.withRecords ? (opts.evidence ?? recordEvidence(t)) : undefined
  return lineShares(
    t,
    rootId,
    (p) => {
      if (opts.hidden?.(p)) return undefined
      const groups = personGroups(t, p)
      if (groups.length) return { names: groups }
      const ev = evidence?.get(p.id)
      return ev ? { names: ev.groups, fromRecords: true } : undefined
    },
    { inheritRoot: false, unknown: 'Not recorded' },
  )
}

// Places that are, or were, Indigenous land, recognized by name. This says
// something about the place only: settlers lived in some of these too, so it
// is never used to decide who a person was.
const INDIGENOUS_LAND: [RegExp, string][] = [
  [/\bindian territory\b/i, 'Indian Territory: land set aside for nations removed from the East, made part of Oklahoma in 1907'],
  [/\bunceded\b/i, 'Unceded Indigenous territory'],
  [/\b(wikwemikong|wiikwemkoong)\b/i, 'Wiikwemkoong Unceded Territory, an Anishinaabe community on Manitoulin Island'],
  [/\bbay mills\b/i, 'Bay Mills Indian Community, an Ojibwe reservation'],
  [/\b(garden river|batchewana|walpole island|kahnawake|caughnawaga|akwesasne|kanesatake|tyendinaga|wendake|mashteuiatsh|kitigan zibi|six nations of the grand river)\b/i, 'A First Nation community'],
  [/\bindian reserve\b|\breserve (no\.?|number) ?\d+|\bI\.? ?R\.? ?(no\.? ?)?\d+\b|\bfirst nations?\b/i, 'A First Nations reserve'],
  [/\b(indian )?reservation\b|\brancheria\b/i, 'A reservation'],
]

/** What makes a place Indigenous land, if its name says so. */
export function indigenousLand(placeName: string): string | undefined {
  if (/\bmilitary reservation\b/i.test(placeName)) return undefined
  return INDIGENOUS_LAND.find(([re]) => re.test(placeName))?.[1]
}

/** Marks an Indigenous connection in `heritageConnections` */
export const INDIGENOUS = 'indigenous'
const INDIGENOUS_FACT = /^(tribe|tribal .+|band|first nation|indigenous nation)$/i
const INDIGENOUS_WORDS = /\b(indigenous|native american|american indian|first nations?|aboriginal|m[ée]tis|inuit)\b/i

/**
 * Groups a person and their ancestors (up to `generations` back) are recorded
 * in, or named with in Indigenous records, lower-cased, plus INDIGENOUS when
 * any of them is Indigenous. Used to choose history that belongs to the
 * family's own communities.
 */
export function heritageConnections(t: TreeData, p: Person, generations = 3): Set<string> {
  const out = new Set<string>()
  let level = [p]
  const seen = new Set<number>()
  for (let gen = 0; gen <= generations && level.length; gen++) {
    const next: Person[] = []
    for (const q of level) {
      if (seen.has(q.id)) continue
      seen.add(q.id)
      for (const f of recordedHeritage(t, q)) {
        if (!f.group) continue
        out.add(f.value.toLowerCase())
        if (INDIGENOUS_FACT.test(f.label) || INDIGENOUS_WORDS.test(f.value) || nationsIn(f.value).length) out.add(INDIGENOUS)
      }
      const ev = personRecordEvidence(t, q)
      if (ev) {
        if (ev.indigenous) out.add(INDIGENOUS)
        for (const g of ev.groups) out.add(g.toLowerCase())
      }
      const line = lineParents(t, q.id)
      for (const par of [line.father, line.mother]) if (par) next.push(par)
    }
    level = next
  }
  return out
}

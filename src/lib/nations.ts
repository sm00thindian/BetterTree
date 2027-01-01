import type { Source } from './model'

// The names of Indigenous nations, and how to tell from a source's title that
// it is a record of one. Nothing here reads a person: see heritage.ts.

// Record collections that list only members of Indigenous nations: census and
// annuity rolls, treaty schedules, enrollment and scrip records.
const INDIGENOUS_RECORD =
  /\b(indian (census(es)?|rolls?|agency|agencies|affairs|schools?|claims?|annuit(y|ies)|tribes?|reservations?|reserves?|bands?)|native american|first nations?|aboriginal|half[- ]?breeds?|mixed[- ]?bloods?|m[ée]tis|dawes|guion miller|(durant|baker|henderson|mullay|siler|chapman|drennen|swetland|hester|churchill) rolls?(?! (of honou?r|call)\b)|eastern cherokee|treaty with the|annuity (pay ?)?rolls?|band (lists?|membership)|tribal (rolls?|census|enrollment)|bureau of indian)\b/i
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
export const ANY_NATION = alternation(NATION_NAMES)
export const PLAIN_NATION = alternation(NATION_NAMES.filter((n) => !PLACE_LIKE.has(n)))
/** Run on folded text (see `fold`) */
const NATIONS = new RegExp(`\\b(${ANY_NATION})s?\\b`, 'g')
export const IS_NATION = new RegExp(`^(${ANY_NATION})s?$`)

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
export const fold = (s: string) =>
  s
    .replace(/[\u00C0-\u024F]/g, (c) => c.normalize('NFD')[0])
    .replace(/[\u2018\u2019]/g, "'")
    .toLowerCase()

export const groupKey = (name: string) => {
  const folded = fold(name.normalize('NFC'))
  return SAME_NATION.find((set) => set.includes(folded))?.[0] ?? folded
}

/** "nez perce" → "Nez Perce", "ho-chunk" → "Ho-Chunk", "mi'kmaq" → "Mi'kmaq" */
export const titleCase = (words: string) => words.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_, gap: string, letter: string) => gap + letter.toUpperCase())

const PLACE_BEFORE = /\b(north|south|east|west|new|fort|lake|port|mount|upper|lower)\s+$/
/** Words after a nation's name that make it a place */
const PLACE_WORD = 'county|co|city|town|township|parish|valley|falls|lake|river|strip|outlet'
const PLACE_AFTER = new RegExp(`^s?\\s+(${PLACE_WORD}|creek|territory|district|springs|rapids|bay|island|mountains?|hills)\\b`)

const PEOPLE_AFTER = /^s?\)?\s+(nation|tribes?|indians|indian tribe|by blood)\b/

/** The nations a title or a fact's value names, as written, leaving out names that are part of a place: "Cheyenne River", "Lake Huron", "Crow Creek". */
export function nationsIn(text: string): string[] {
  const nfc = text.normalize('NFC')
  const folded = fold(nfc)
  const names = new Map<string, string>()
  for (const m of folded.matchAll(NATIONS)) {
    const before = folded.slice(0, m.index)
    const after = folded.slice(m.index + m[1].length)
    // "Upper Creek Nation", "Poarch Creek Indians": what follows says it is the people, whatever comes before
    if (!PEOPLE_AFTER.test(after)) {
      if (PLACE_BEFORE.test(before) || PLACE_AFTER.test(after)) continue
      // "Sugar Creek" is a stream; "the Creek", "Muscogee (Creek)" are the nation
      if (m[1] === 'creek' && /[a-z]\s+$/.test(before) && !/\b(the|of|and|or|with|by|for)\s+$/.test(before)) continue
    }
    const name = titleCase(nfc.slice(m.index, m.index + m[1].length))
    names.set(name.toLowerCase(), name)
  }
  return [...names.values()]
}

// Rolls and censuses a title gives only by the nation's name: "Armstrong Roll
// of Choctaws", "Chickasaw Nation Census, 1890". The name alone is never enough,
// since it is often a county, a town or a regiment too. It has to belong to the
// roll, and one that is also a place needs "Nation", "Tribe" or "Indians" with it.
const PEOPLE = '(nation|tribes?|tribal|indians?|bands?)'
/** A nation named as a people: "Choctaw Nation", "Osage Indians" */
const NATION_PEOPLE = `(${ANY_NATION})s?\\s+${PEOPLE}`
/** Words with "roll" that make it a roll of something else, such as the soldiers of an Indian war */
const OTHER_ROLL = 'tax|assessment|voters?|voting|electoral|poll|jury|honou?r|church|school|pay|payroll|militia|regiment|company|guards?|rifles|cavalry|infantry|artillery|volunteers|crew|class|wars?|campaigns?|expeditions?|uprising|outbreak|disturbances'
/** Words after a nation's name that make it a club, a school or a unit named for it: "Choctaw Lodge", "Comanche Chapter, DAR" */
const CLUB = 'lodge|chapter|camp|post|club|society|auxiliary|legion|battalion|brigade|squadron|college|university|airlines'
const NAMED_FOR = `${OTHER_ROLL}|${PLACE_WORD}|${CLUB}`
/** Words that put someone among a nation rather than of it: "Roll of Teachers in the Choctaw Nation" */
const AMONG = 'in|to|at|near|among|against|with|for'
const filler = (not: string, most: number) => `((?!(${not})\\b)[\\w'-]+[\\s,:]+){0,${most}}?`
const FILLER = filler(NAMED_FOR, 3)
// The nations' own counties and towns may come between: "Choctaw Nation, Atoka County, 1885 Census"
const NATION_FILLER = filler(OTHER_ROLL, 5)
const NOT_UNIT = `(?!\\s+(${NAMED_FOR})\\b)`
// "Muster Roll of Seneca, New York" is the town's; "Roll of Choctaw, Chickasaw and Creek" is the nations'
const NOT_TOWN = `(?!,\\s*(?!(${ANY_NATION}|indian|eastern)s?\\b)[a-z])`
const PLAIN = `((${PLAIN_NATION})s\\b|(${PLAIN_NATION})\\b${NOT_TOWN})${NOT_UNIT}`
const ROLLS = '(annuity|allotment|citizenship|emigration|enroll?ment|per capita|removal) (cards?|jackets?|lists?|packets?|payments?|records?|registers?)|rolls?'
const OF = `of (the )?${filler(`${NAMED_FOR}|${AMONG}`, 3)}`
/** The nation after the record, as an archive's catalogue writes it: "Enrollment Cards, Choctaw Nation" */
const THEN_NATION = `[\\s,:]+(\\d{4}[\\s,:]+)?(the )?${NATION_PEOPLE}\\b${NOT_UNIT}`
const NATION_ROLL = new RegExp(
  [
    `\\b(${ANY_NATION})s? by blood\\b`,
    `\\b(${PLAIN_NATION})s?\\s+${FILLER}(${ROLLS})\\b`,
    `\\b${NATION_PEOPLE}[\\s,:]+${NATION_FILLER}(${ROLLS})\\b`,
    `\\b(${ROLLS}) ${OF}(${PLAIN}|${NATION_PEOPLE}\\b${NOT_UNIT})`,
    `\\b(${ROLLS})${THEN_NATION}`,
    `\\benroll?ment of (the )?(${ANY_NATION})s? (newborns?|minors?|citizens)\\b`,
  ].join('|'),
)
/** Taken out of a title before looking for a nation's roll: "Fort Apache", "Lake Huron", "Tax Roll" */
const NOT_A_ROLL = new RegExp(`\\b(fort|lake|port|mount)\\s+[a-z]+|\\b(${OTHER_ROLL})\\s+rolls?\\b`, 'g')
const NATION_CENSUS = new RegExp(
  [
    `\\b${NATION_PEOPLE}[\\s,:]+${NATION_FILLER}census\\b`,
    `\\bcensus ${OF}((${PLAIN_NATION})s\\b|${NATION_PEOPLE}\\b)`,
    `\\bcensus( cards?)?${THEN_NATION}`,
  ].join('|'),
)
/** A census of the people themselves, as Indian agents took them every year: "Census of the Menominee Tribe, 1910" */
const PEOPLE_CENSUS = new RegExp(`\\bcensus ${OF}(${ANY_NATION})s?\\s+(tribes?|indians?|bands?)\\b(?! territory)`)
/** The federal census counted everyone living in a nation's territory, most of them settlers by 1900. The nations' own censuses are from other years. */
const FEDERAL_CENSUS = /\b(federal|(united states|u\.? ?s\.?),? (\d{4} )?(decennial )?census|population schedules?|(twelfth|thirteenth|fourteenth|fifteenth|sixteenth) census|1860|19[0-5]0|1907)(?!\w)/
/** Rolls of people who were citizens, or lived there, or were held as slaves there, but were not listed as of the nation by blood */
const NOT_BY_BLOOD = /\b(freedm[ae]n|freedwom[ae]n|intermarried|intruders?|slaves?|enslaved|whites)\b/
/** Wording for those people that would otherwise read as the nation's own: "Intermarried Citizens", "Intermarried Whites and Freedmen" */
const OTHERS = /\b(((intermarried|white|adopted)( (whites?|citizens|persons))?|intruders?|citizens by (inter)?marriage)(,? (and|&) freedm[ae]n)?|freedm[ae]n citizens)\b/g
/** "Cherokees, Delawares, Freedmen": the nations first, then the others on the same roll */
const NATIONS_TOO = new RegExp(`\\b(${ANY_NATION})s(,| and| &)[\\s,]*(freedm[ae]n|intermarried|whites|slaves)\\b`)
/** The Five Tribes' own records, not a history of them */
const FIVE_TRIBES = /\bfive (civilized )?tribes\b/
const FIVE_TRIBES_RECORD = /\b(commission|superintenden(t|cy)|agency|enroll?(ment|ed)|rolls?|census|citizens(hip)?|allotments?|annuity|cards?|jackets?|packets?)\b/
/** An application is what a family claimed, and most were turned down, so a nation's name on one is not enough. A collection known by its own name (Dawes, Guion Miller) is read before this. */
const APPLICATION = /\bapplications?\b/
/** One way of writing the breaks in a title: "Choctaw Nation (1885) Census" and "Choctaw Nation – 1885 Census" read as if with commas. A nation in brackets is part of the name: "Muscogee (Creek) Nation". */
const BRACKETED_NATION = new RegExp(`\\(((${ANY_NATION})s?)\\)`, 'g')
const plainPunctuation = (folded: string) => folded.replace(/\s+/g, ' ').replace(BRACKETED_NATION, '$1').replace(/ ?[()\u2013\u2014;/] ?|\.(?=\s|,|$)/g, ', ')
/** A roll that lists those by blood as well */
const BY_BLOOD_TOO = /\b(by blood|citizens)\b|(\band|&) freedm[ae]n\b|\bindians?(,|;| and\b| &)/

/**
 * For a source title: undefined if it is not an Indigenous record, else the nations it names (possibly none).
 * A roll of a nation's Freedmen alone says nothing either way of descent from the nation, so it is not read as one.
 */
export function indigenousRecordNations(title: string): string[] | undefined {
  const folded = fold(title.normalize('NFC'))
  if (NOT_BY_BLOOD.test(folded) && !BY_BLOOD_TOO.test(folded.replace(OTHERS, ' ')) && !NATIONS_TOO.test(folded)) return undefined
  if (INDIGENOUS_RECORD.test(title)) return nationsIn(title)
  if (APPLICATION.test(folded)) return undefined
  const text = plainPunctuation(folded)
  if (NATION_ROLL.test(text.replace(NOT_A_ROLL, ' '))) return nationsIn(title)
  // Where the title is a federal census's, only a census of the people themselves counts
  const census = FEDERAL_CENSUS.test(folded) ? PEOPLE_CENSUS.test(text) : NATION_CENSUS.test(text) || (FIVE_TRIBES.test(text) && FIVE_TRIBES_RECORD.test(text))
  return census ? nationsIn(title) : undefined
}

// Kept by the source itself, since one record is often cited for a great many people
const READ = new WeakMap<Source, { nations?: string[] }>()
/** `indigenousRecordNations` for a source, read once */
export function nationsOfSource(source: Source): string[] | undefined {
  let read = READ.get(source)
  if (!read) READ.set(source, (read = { nations: indigenousRecordNations(source.name) }))
  return read.nations
}

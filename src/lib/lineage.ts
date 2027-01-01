import type { GDate, Person, TreeData, TreeEvent } from './model'
import { eventsOf, type CountryOf } from './census'
import { earliest, latest } from './rmdate'
import { ancestorsOf, birthChildrenOf, birthDate, birthFact, birthOf, birthYear, deathDate, deathFact, deathOf, isLikelyLiving, parentLinks, parentWord } from './tree'

// Lines of proof, and the ancestors whose service a lineage society asks about.
// The societies decide who may join and what proves it. Nothing here says that
// anyone qualifies: only what the tree records, and what it has no source for.

export interface Society {
  name: string
  who: string
  service: string
  url: string
}

export type PeriodId = 'revolution' | 'early'

export interface Period {
  id: PeriodId
  title: string
  /** The years of service that count, inclusive */
  from: number
  to: number
  societies: Society[]
  /** Wording that places service in this period whatever the date beside it, as on a pension granted decades later */
  named: RegExp
  /** How the page refers to that wording */
  called: string
  /** Narrower years that one of the societies asks for, and the label service in them is given */
  within?: { label: string; from: number; to: number }
}

/** When the rules below were last checked */
export const RULES_READ = 'December 2026'

export const PERIODS: Period[] = [
  {
    id: 'revolution',
    title: 'American Revolution',
    from: 1775,
    to: 1783,
    named: /\b(revolutionary (war|soldiers?|patriots?)|american revolution|continental (army|line|navy)|war (of|for) (american )?independence|battle of point pleasant)\b/i,
    called: 'the Revolution',
    societies: [
      { name: 'Daughters of the American Revolution', who: 'Women aged 18 or over', service: 'April 19, 1775 to November 26, 1783, as a soldier, in a civil office or by giving aid', url: 'https://www.dar.org/national-society/become-member/how-join' },
      { name: 'Sons of the American Revolution', who: 'Men', service: 'The same dates and kinds of service, and the Battle of Point Pleasant in 1774', url: 'https://www.sar.org/step-1' },
    ],
  },
  {
    id: 'early',
    title: 'Early republic and the War of 1812',
    from: 1784,
    to: 1815,
    named: /\bwar of 1812\b/i,
    called: 'the War of 1812',
    within: { label: 'War of 1812', from: 1811, to: 1815 },
    societies: [
      { name: 'United States Daughters of 1812', who: 'Women aged 18 or over', service: '1784 to 1815, civil, military or naval. One of its own pages says 1794, so ask', url: 'https://www.usdaughters1812.org/membership/' },
      { name: 'General Society of the War of 1812', who: 'Men', service: 'November 7, 1811 to July 18, 1815, in the US forces or a militia called out', url: 'https://gswar1812.org/qualifications-for-membership' },
    ],
  },
]
const ENEMY = 'loyalists?|british army|royal navy|hessians?'
/** Service on another side, which none of these societies counts */
const OTHER_SIDE = new RegExp(`\\b(${ENEMY}|canad(a|ian)|united empire)\\b`, 'i')
/** The same in a fact's own words, where Canada may only be where an American fought */
const OTHER_SIDE_FACT = new RegExp(`\\b(${ENEMY}|united empire|canadian(?! (campaign|expedition|regiment|frontier|border))|canada,? (militia|regiment)|militia of (upper |lower )?canada)\\b`, 'i')
/** The other side named as the enemy: "captured by the British Army" */
const AS_ENEMY = new RegExp(`\\b(against|fought|fighting|(captured|taken|wounded|killed|impressed) by|prisoner of) (the )?(${ENEMY})\\b`, 'gi')
const SERVICE_FACT = /\b(militar|militia|enlist|muster|discharge|(war|army|naval|civil|public|patriotic) service|soldier)/i
const SOLDIER = /\b(soldier|militia(man)?|minutem[ae]n|regiment|infantry|dragoons?|continental)\b/i
const GRANT = 'pension|bounty|land (grant|warrant)'
/** Granted for service, often long after it, so its date says nothing of when that was */
const AFTER_SERVICE = new RegExp(`\\b(${GRANT})`, 'i')
/** A fact whose details are about such a grant ("Widow’s pension"), not service with a pension number noted after it */
const AFTER_SERVICE_DETAILS = new RegExp(`^\\W*([\\w’']+\\s+){0,2}(${GRANT})`, 'i')
/** Papers of the societies themselves. They are cited for a whole line, so they do not say which war a dated fact belongs to. */
const SOCIETY_PAPERS = /\b((sons|daughters) of|society of the war)\b/i

export interface BirthAncestor {
  person: Person
  /** 1 for a parent */
  generation: number
  /** From the descendant up to this ancestor, both included */
  path: Person[]
}

/** Ancestors reached by birth alone, nearest first. A society asks for descent by blood, so a line through an adoption is not one. */
export function birthAncestors(t: TreeData, rootId: number): BirthAncestor[] {
  const root = t.people[rootId]
  if (!root) return []
  const out = new Map<number, BirthAncestor>([[rootId, { person: root, generation: 0, path: [root] }]])
  // A Map is read in the order it is filled, so it is also the queue
  for (const { generation, path } of out.values())
    for (const { parent, tie } of parentLinks(t, path.at(-1)!.id))
      if (!tie && !out.has(parent.id)) out.set(parent.id, { person: parent, generation: generation + 1, path: [...path, parent] })
  return [...out.values()].slice(1)
}

export interface Evidence {
  /** The fact as recorded, or that a record names the person */
  text: string
  /** Titles of the sources the fact is cited to */
  sources: string[]
  /** The narrower service this is, when the period has one (`within`) */
  label?: string
}

export interface Candidate extends BirthAncestor {
  evidence: Evidence[]
}
export interface Lead extends BirthAncestor {
  reason: string
  /** The tree says something of service, more than an age and a place */
  hint: boolean
}

const sourceTitles = (t: TreeData, citationIds: number[]) => [...new Set(citationIds.map((c) => t.sources[t.citations[c]?.sourceId]?.name).filter(Boolean))]
/** Whether a date falls in some years; "from 1774 to 1781" does when any of its years do */
const during = ({ year, year2, modifier }: GDate, { from, to }: { from: number; to: number }) => year !== undefined && year <= to && ((modifier === 'from' && year2) || year) >= from

/**
 * Whether a person could have served then, by the years the tree has. The youngest drummers were about ten.
 * A "before" or "after" is given the benefit of the doubt unless `asWritten`, which goes by the year beside it.
 */
function couldServe(t: TreeData, p: Person, { from, to }: Period, asWritten = false) {
  const [b, d] = [birthDate(t, p), deathDate(t, p)]
  // Without a death, someone born long before the period is not taken to have lived into it
  if (b?.year !== undefined && d?.year === undefined && b.modifier !== 'after' && b.year < from - 90) return false
  const born = asWritten ? b?.year : earliest(b)
  // `latest` gives the end of a bare year, which is the start of the next
  const died = asWritten ? d?.year : d && Math.ceil(latest(d) ?? Infinity) - 1
  if (born !== undefined && Math.floor(born) > to - 10) return false
  if (died === undefined) return true
  // With no birth, a death long after the period is no sign of having been alive in it
  return died >= from && (born !== undefined || (d?.year ?? 0) <= to + 90)
}

/** Whether the tree has the person, or the birth of a child of theirs, in the United States by then */
function inUnitedStates(t: TreeData, p: Person, by: number, countryOf: CountryOf) {
  const births = birthChildrenOf(t, p.id).flatMap((c) => birthFact(t, c) ?? [])
  return [...eventsOf(t, p), ...births].some((e) => e.date.year !== undefined && e.date.year <= by && countryOf(e.placeId) === 'United States')
}

const isService = (e: TreeEvent) => SERVICE_FACT.test(e.type) || AFTER_SERVICE.test(e.type) || (e.type === 'Occupation' && SOLDIER.test(e.details))
const isAfterService = (e: TreeEvent) => AFTER_SERVICE.test(e.type) || AFTER_SERVICE_DETAILS.test(e.details)
const wordsOf = (e: TreeEvent) => `${e.type} ${e.details}`
const datedIn = (e: TreeEvent, period: Period) => isService(e) && !isAfterService(e) && during(e.date, period)

/** Whether a fact is about another side, by its own words or, for service, because every source cited for it is */
function onOtherSide(t: TreeData, e: TreeEvent) {
  const sources = sourceTitles(t, e.citationIds)
  return OTHER_SIDE_FACT.test(wordsOf(e).replace(AS_ENEMY, '')) || (isService(e) && sources.length > 0 && sources.every((s) => OTHER_SIDE.test(s)))
}

/** Whether a dated fact, or a source that is about the fact itself, names the war of another period */
const namesAnother = (t: TreeData, e: TreeEvent, period: Period) =>
  PERIODS.some((o) => o !== period && (o.named.test(wordsOf(e)) || sourceTitles(t, e.citationIds).some((s) => o.named.test(s) && !SOCIETY_PAPERS.test(s))))

function evidenceOf(t: TreeData, p: Person, facts: TreeEvent[], period: Period, countryOf: CountryOf): Evidence[] {
  const out: Evidence[] = []
  const told = new Set<string>()
  const names = (title: string) => period.named.test(title) && !OTHER_SIDE.test(title)
  for (const e of facts) {
    const sources = sourceTitles(t, e.citationIds)
    if (onOtherSide(t, e)) {
      // What is cited for service on another side is no sign of service on this one
      for (const s of sources) told.add(s)
      continue
    }
    const here = datedIn(e, period)
    const elsewhere = !here && PERIODS.some((o) => datedIn(e, o))
    const named = period.named.test(wordsOf(e)) || (isService(e) && sources.some((s) => names(s) && !(elsewhere && SOCIETY_PAPERS.test(s))))
    const country = countryOf(e.placeId)
    const dated = here && !namesAnother(t, e, period) && !sources.some((s) => OTHER_SIDE.test(s)) && (country ? country === 'United States' : inUnitedStates(t, p, period.to, countryOf))
    if (!named && !dated) continue
    for (const s of sources) told.add(s)
    out.push({ text: [e.type, e.date.display, e.details].filter(Boolean).join(' · '), sources, label: period.within && (named || during(e.date, period.within)) ? period.within.label : undefined })
  }
  // A title alone is a sign only for someone the tree has a date for: it may be cited for the whole line
  if ((!birthDate(t, p) && !deathDate(t, p)) || !couldServe(t, p, period, true)) return out
  for (const title of sourceTitles(t, [...p.citationIds, ...facts.flatMap((e) => e.citationIds)]))
    if (!told.has(title) && names(title)) out.push({ text: `Named in ${title}`, sources: [], label: period.within?.label })
  return out
}

/** Ancestors by birth with service on record for a period, and those who were the right age and in the right place for it */
export function serviceIn(t: TreeData, ancestors: BirthAncestor[], period: Period, countryOf: CountryOf): { recorded: Candidate[]; leads: Lead[] } {
  const recorded: Candidate[] = []
  const leads: Lead[] = []
  for (const a of ancestors) {
    const p = a.person
    if (!couldServe(t, p, period)) continue
    const facts = p.eventIds.flatMap((id) => t.events[id] ?? [])
    const evidence = evidenceOf(t, p, facts, period, countryOf)
    if (evidence.length) {
      recorded.push({ ...a, evidence })
      continue
    }
    const service = facts.filter(isService)
    if (service.some((e) => onOtherSide(t, e))) continue
    const noted = [p.note, ...facts.map((e) => e.note)].some((n) => period.named.test(n))
    const undated = service.find((e) => (e.date.year === undefined || (isAfterService(e) && e.date.year >= period.from)) && !PERIODS.some((o) => [wordsOf(e), ...sourceTitles(t, e.citationIds)].some((s) => o.named.test(s))))
    // Dated in the period, for someone the tree places nowhere at all
    const unplaced = eventsOf(t, p).some((e) => countryOf(e.placeId)) ? undefined : service.find((e) => datedIn(e, period) && !namesAnother(t, e, period))
    const born = birthYear(t, p)
    const died = deathDate(t, p)
    const until = died?.year === undefined || died.modifier === 'after' ? period.to : Math.min(period.to, died.year)
    if (noted) leads.push({ ...a, hint: true, reason: `The notes mention ${period.called}` })
    else if (unplaced) leads.push({ ...a, hint: true, reason: `${unplaced.type} recorded (${unplaced.date.display}), with nothing to say where` })
    else if (undated) leads.push({ ...a, hint: true, reason: `${undated.type} recorded, with nothing to say which years` })
    // Most who served were men, so a woman is listed only when the tree says something more
    else if (p.sex !== 'F' && born !== undefined && born <= period.to - 16 && born >= period.from - 60 && inUnitedStates(t, p, period.to, countryOf))
      leads.push({ ...a, hint: false, reason: `Aged ${Math.max(0, period.from - born)} to ${until - born}, and in the United States` })
  }
  return { recorded, leads: leads.sort((x, y) => Number(y.hint) - Number(x.hint)) }
}

/** How many ancestors are left out because the only way to them is through an adoption */
export const ancestorsByAdoption = (t: TreeData, rootId: number, byBirth: BirthAncestor[]) => ancestorsOf(t, rootId).size - byBirth.length

export type ProofStatus = 'sourced' | 'unsourced' | 'missing'

export interface ProofItem {
  /** What has to be shown: the fact that stands for it may be a baptism or a burial */
  step: 'Birth' | 'Marriage' | 'Death'
  status: ProofStatus
  fact?: TreeEvent
  sources: string[]
}

export interface ProofStep {
  person: Person
  /** What they are to the person before them: "Mother", "Adoptive father". Unset for the first. */
  parent?: string
  /** False when that is by something other than birth */
  byBirth: boolean
  items: ProofItem[]
}

/**
 * What the tree has to show for each step of a line, from the descendant up to
 * the ancestor: every birth and death, and the marriage each child on the line
 * was born to. A source counts when it is cited on that very fact. Where a step has
 * two facts (a marriage entered twice, a burial beside an undated death), the cited one stands for it.
 */
export function proofLine(t: TreeData, path: Person[]): ProofStep[] {
  const item = (step: ProofItem['step'], ...facts: (TreeEvent | undefined)[]): ProofItem => {
    const told = facts.filter((f) => f && (f.date.display || f.placeId !== undefined || f.citationIds.length))
    const said = told.find((f) => f?.citationIds.length) ?? told[0]
    return { step, fact: said, status: !said ? 'missing' : said.citationIds.length ? 'sourced' : 'unsourced', sources: said ? sourceTitles(t, said.citationIds) : [] }
  }
  return path.map((person, i) => {
    const link = i ? parentLinks(t, path[i - 1].id).find((l) => l.parent.id === person.id) : undefined
    const items = [item('Birth', birthFact(t, person), birthOf(t, person))]
    if (link) items.push(item('Marriage', ...t.families[link.familyId].eventIds.map((id) => t.events[id]).filter((e) => e?.type === 'Marriage')))
    if (!isLikelyLiving(t, person)) items.push(item('Death', deathFact(t, person), deathOf(t, person)))
    return { person, parent: link && parentWord(link), byBirth: !link?.tie, items }
  })
}

export const PROOF_WORDS: Record<ProofStatus, string> = { sourced: 'Sourced', unsourced: 'No source', missing: 'Not recorded' }

/** How many steps of a line have a source, out of all there are */
export function proofCount(line: ProofStep[]) {
  const items = line.flatMap((s) => s.items)
  return { sourced: items.filter((i) => i.status === 'sourced').length, total: items.length }
}

/** A line as rows for a spreadsheet, one per thing to show. Someone hidden is named only by `nameOf`. */
export function proofTable(t: TreeData, line: ProofStep[], nameOf: (p: Person) => string, isHidden: (p: Person) => boolean): (string | number)[][] {
  return [
    ['Generation', 'Person', 'To show', 'Status', 'Recorded as', 'Date', 'Place', 'Sources', 'Relationship to the person before'],
    ...line.flatMap(({ person, parent, items }, i) =>
      isHidden(person)
        ? [[i + 1, nameOf(person), '', '', '', '', '', '', '']]
        : items.map(({ step, status, fact, sources }) => [i + 1, nameOf(person), step, PROOF_WORDS[status], fact?.type ?? '', fact?.date.display ?? '', t.places[fact?.placeId ?? -1]?.name ?? '', sources.join('; '), parent ?? '']),
    ),
  ]
}
